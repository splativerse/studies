// Bake fixed-time samples for an offline, rotatable review of the six-face guide.
import { readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, relative, join } from 'node:path'
import { deflateSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { terrainKey } from '../../src/format.js'
import { landClimate } from '../../src/terrain-color.js'
import { weather } from '../../../atmos/src/weather.js'
import { noiseField, clamp } from '../../../atlas/paint.js'
import { experiment } from '../../src/model.js'
import { parameters } from './scenario.js'
import { tileSource } from '../../src/tiles.js'
import { windowFor } from '../../src/review.js'
import { cubePatch } from './cube-patch.js'

const [config, data, output, coast, seam] = process.argv.slice(2)
const guide = JSON.parse(readFileSync(config))
const p = parameters(guide)
const b = readFileSync(data)
const cube = cubePatch(
  guide,
  new Float32Array(b.buffer, b.byteOffset, b.length / 4),
  'coarse-v1',
  p.radiusKm * 1000,
)
const original = tileSource(p),
  guided = tileSource(p, cube)
const sites = [coast, seam].map((path, i) => {
  const { site, target, terrainId, level = 6 } = JSON.parse(readFileSync(path))
  if (terrainKey(terrainId) !== original.terrainId) throw Error('Location belongs to a different planet')
  if (site !== ['coast', 'seam'][i]) throw Error('Supply coast then seam guide JSON')
  const page = join(dirname(path), basename(path, '.json') + '.html')
  const href = relative(dirname(output), page).split('/').map(encodeURIComponent).join('/')
  return { up: windowFor(target, level).position(0.5, 0.5), href }
})
const model = experiment(p)
const field = model.frame(p.tick)[1].field
const { at } = weather(field),
  w = {},
  noise = noiseField(998)
const width = 3072,
  height = width / 2,
  count = width * height
const layers = model.terrain.layers
const water = layers && original.surfaceWater()
const baseline = layers && tileSource({ ...p, geology: 'orbis' })
const bytes = new Uint8Array(count * (layers ? 15 : 9))
const heights = new Int16Array(bytes.buffer, 0, count * 3)
const legacy = layers && new Int16Array(bytes.buffer, count * 9, count)
const dry = bytes.subarray(count * 6),
  ice = bytes.subarray(count * 7),
  cloud = bytes.subarray(count * 8, count * 9)
let area = 0,
  sea = 0,
  changedMask = 0,
  change = 0
const metres = (h) => Math.sign(h) * Math.max(1, Math.round(Math.abs(h)))
for (let j = 0; j < height; j++) {
  const lat = Math.PI * (0.5 - (j + 0.5) / height)
  const y = Math.sin(lat),
    r = Math.cos(lat)
  for (let i = 0; i < width; i++) {
    const k = j * width + i,
      lon = 2 * Math.PI * ((i + 0.5) / width - 0.5)
    const x = r * Math.cos(lon),
      z = r * Math.sin(lon)
    const up = [z, y, x]
    const a = original.ground(up),
      h = guided.ground(up)
    if (h < 0 !== a < 0) throw Error('Guided terrain changed shoreline')
    heights[k] = metres(a)
    heights[k + count] = metres(h)
    heights[k + 2 * count] = metres(cube.guide(up).height)
    area += r
    if (Math.sign(heights[k + 2 * count]) !== Math.sign(heights[k])) changedMask += r
    if (h < 0) sea += r
    else change += Math.abs(h - a) * r
    at(x, y, z, w)
    if (layers) {
      const s = layers.sample(up)
      const pool = water.sample(up, a)
      if (pool) bytes[count * 14 + k] = pool.depthM > 0 ? 2 + Math.round(253 * clamp(pool.depthM / 100)) : 1
      legacy[k] = metres(baseline.ground(up))
      bytes[count * 11 + k] = s.plate
      bytes[count * 12 + k] = Math.round(255 * clamp(0.5 + 0.58 * (s.convergence - s.rift)))
      bytes[count * 13 + k] = Math.round(255 * clamp(0.5 + s.delta / 300))
    }
    const texture = model.terrain.sample(x, y, z).texture
    const grain =
      0.54 * noise(61 * x, 61 * y, 61 * z) + 0.26 * noise(171 * x, 171 * y, 171 * z) + 0.37 * texture
    dry[k] = Math.round(255 * clamp(1.3 - 1.15 * w.fetch - 0.007 * p.humidity + 0.4 * texture + 0.17 * grain))
    const frozen = h < 0 ? w.ice / Math.max(0.01, w.wet) : w.snowCover / Math.max(0.1, 1 - w.wet)
    ice[k] = Math.round(255 * clamp(frozen + grain * frozen * (1 - frozen)))
    const low = w.cover * clamp(0.69 + 0.2 * w.tower + 0.36 * w.detail)
    const high = field.upper.sample(x, y, z) * clamp(0.72 + 0.28 * w.detail)
    cloud[k] = Math.round(255 * clamp(low + (1 - low) * high))
  }
}
if (!cloud.some(Boolean)) throw Error('Missing cloud samples')
console.log({
  water: sea / area,
  coarseWaterlineChangedFraction: changedMask / area,
  meanAbsoluteLandChangeM: change / (area - sea),
  sites,
})
const meta = { world: p.world, width, sites, seed: p.landSeed, radius: p.radiusKm, tick: p.tick }
meta.equator = landClimate(field)
if (layers) {
  // Only major catchments are visible from orbit. Store four directions
  // per curve so confluences line up in every projection.
  meta.routes = water.channels
    .filter((r) => r.km2 >= 40000)
    .map(({ a, u, v, b, km2 }) => [
      ...[...a, ...u, ...v, ...b].map((x) => Math.round(x * 1e5)),
      Math.min(3, Math.floor(Math.log2(km2 / 40000))),
    ])
  console.log('Inland basins', water.bodies.length)
  const { eroded, deposited, exported } = layers.sediment
  console.log({ links: meta.routes.length, eroded, deposited, exported })
}
const packed = deflateSync(bytes).toString('base64')
const here = (name) => new URL(name, import.meta.url)
const bundle = await build({
  entryPoints: [fileURLToPath(here('planet-view.js'))],
  bundle: true,
  write: false,
  minify: true,
})
const html = readFileSync(here('planet.html'), 'utf8')
writeFileSync(
  output,
  html
    .replace('/*viewer*/', () => bundle.outputFiles[0].text)
    .replace('/*meta*/', () => JSON.stringify(meta).replaceAll('<', '\\u003c'))
    .replace('/*samples*/', packed),
)
