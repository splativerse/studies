// Bake a portable comparison from one local inference. No weights or Python
// runtime go into either the standalone study or the comparison.
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'
import { terrainKey } from '../../src/format.js'
import { parameters } from './scenario.js'
import { tileSource } from '../../src/tiles.js'
import { windowFor, review } from '../../src/review.js'
import { terrainPatch } from './patch.js'

const [, , guidePath, rawPath, cubePath, cubeData, out] = process.argv
const cubeConfig = JSON.parse(readFileSync(cubePath))
const cube = readFileSync(cubeData)
const config = JSON.parse(readFileSync(guidePath))
if (terrainKey(cubeConfig.terrainId) !== terrainKey(config.terrainId) || cubeConfig.seed !== config.seed)
  throw Error('Guides belong to different planets')
const bytes = readFileSync(rawPath)
if (bytes.length !== 1024 * 1024 * 4) throw Error('Expected a 1024 × 1024 float32 grid')
const id = 'diffusion-v1/' + createHash('sha256').update(bytes).update(JSON.stringify(config)).digest('hex')
const raw = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4)
const patch = terrainPatch(config, raw, id)
const view = windowFor(config.target, config.level ?? 6)
const params = parameters(config)
const before = review(tileSource(params), view)
const after = review(tileSource(params, patch), view)
const { data, w, h } = before.fine
const estuaries = patch.estuaries()
const blend = review(tileSource(params, estuaries), view)
if (blend.edgeError || blend.parentError || !blend.fine.data.every(Number.isFinite))
  throw Error('Drainage blend failed')
const channels = data.map((_, i) =>
  estuaries.stream(view.position((i % (w + 1)) / w, Math.floor(i / (w + 1)) / h)),
)
const signed = review(tileSource(params, patch.signed), view)
const model = signed.fine.data
if (!model.every(Number.isFinite) || signed.edgeError || signed.parentError)
  throw Error('Raw tile join failed')
const wet = (v) => v <= 0
const changed = (a) => a.reduce((sum, v, i) => sum + (wet(v) !== wet(data[i])), 0)
if (changed(after.fine.data) || after.parentError || after.edgeError)
  throw Error('Terrain constraints failed')
const stats = {
  params,
  level: config.level ?? 6,
  site: config.site,
  geology: params.geology,
  target: config.target,
  signedEdges: signed.edgeError,
  signedParent: signed.parentError,
  terrainId: terrainKey(config.terrainId),
  seed: config.seed,
  cubeId: 'coarse-v1/' + createHash('sha256').update(cube).digest('hex'),
  vertices: data.length,
  rawChanges: changed(model),
  blendChanges: changed(blend.fine.data),
  reshaped: blend.fine.data.reduce((n, v, i) => n + (wet(v) !== wet(model[i])), 0),
  mouths: estuaries.mouths.length,
  maxCatchment: Math.round(Math.max(0, ...estuaries.mouths.map((m) => m.km2))),
  lockedChanges: changed(after.fine.data),
  parentError: after.parentError,
  edgeError: after.edgeError,
  widthKm: Math.round(after.widthM / 1000),
}
console.log(stats)
const script = await build({
  entryPoints: [fileURLToPath(new URL('./viewer.js', import.meta.url))],
  bundle: true,
  minify: true,
  write: false,
})
const heights = [data, after.fine.data, model, blend.fine.data, channels].map((a) =>
  Buffer.from(a.buffer).toString('base64'),
)
heights.push(cube.toString('base64'))
const html = readFileSync(new URL('./viewer.html', import.meta.url), 'utf8')
writeFileSync(
  out,
  html +
    '<script>const grids=' +
    JSON.stringify(heights) +
    ',stats=' +
    JSON.stringify(stats).replaceAll('<', '\\u003c') +
    ';' +
    script.outputFiles[0].text +
    '</script>',
)
