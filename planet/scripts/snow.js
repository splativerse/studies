// Offline comparison over a fixed signed 90 m relief. All scenarios use the
// same height and coast mask to isolate the effect of changing climates.
import { parseArgs } from 'node:util'
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { experiment } from '../src/model.js'
import { placeSnow, retention, snowPage } from '../src/snow-placement.js'
import { snowExample, snowChart, snowFiles } from '../src/snow-chart.js'
export { cases } from '../src/snow-chart.js'

const n = 1024
export function snowInputs(name, tick, seed) {
  const params = snowExample(name, tick, seed)
  const model = experiment(params)
  const chart = snowChart(params, model.frame(0)[1].field)
  return { ...chart.sample(model.frame(tick)[1].field), params }
}

function timed(fn, runs) {
  let value
  const costs = []
  for (let i = 0; i < runs + 2; i++) {
    const start = performance.now()
    value = fn()
    if (i >= 2) costs.push(performance.now() - start)
  }
  costs.sort((a, b) => a - b)
  return { value, p50: costs[Math.ceil(0.5 * runs) - 1], p95: costs[Math.ceil(0.95 * runs) - 1] }
}

export async function buildSnow(args) {
  const { values } = parseArgs({
    args,
    options: {
      out: { type: 'string' },
      case: { type: 'string', default: 'water' },
      tick: { type: 'string', default: '64' },
      seed: { type: 'string', default: '1729' },
      bench: { type: 'boolean' },
    },
  })
  const tick = Number(values.tick),
    seed = Number(values.seed)
  if (!values.out || ![tick, seed].every((v) => Number.isInteger(v) && v >= 0 && v <= 0xffffffff))
    throw Error('Use --out NEW_DIRECTORY [--case water|methane|warm|dry|airless] [--tick N] [--seed N] [--bench]')
  const start = performance.now()
  const input = snowInputs(values.case, tick, seed)
  const { heightM, mass, persistent, forcing, params } = input
  const sampledMs = performance.now() - start
  const repeats = 20
  const times = {}
  const measure = (label, fn) => {
    if (!values.bench) return fn()
    const { value, ...costs } = timed(fn, repeats)
    times[label] = costs
    return value
  }
  const budget = mass.some((v) => v > 0)
  let result
  if (!budget) result = { snowKgM2: mass, persistentSnowKgM2: persistent }
  else {
    if (values.bench) {
      measure('copy', () => [mass.slice(), persistent.slice()])
      const elevation = measure('heightWeights', () => {
        const out = new Float32Array(n * n)
        const datumM = heightM.reduce((s, h) => s + h, 0) / heightM.length
        for (let i = 0; i < out.length; i++)
          out[i] = Math.exp(Math.max(-4, Math.min(4, (heightM[i] - datumM) / forcing.heightScaleM)))
        return out
      })
      measure('heightOnly', () => placeSnow({ ...input, preference: elevation }))
    }
    const preference = measure('retention', () => retention(heightM, n, forcing))
    result = measure('placement', () => placeSnow({ ...input, preference }))
  }
  if (values.bench)
    measure('page65', () => [
      snowPage(result.snowKgM2, n, 384, 224),
      snowPage(result.persistentSnowKgM2, n, 384, 224),
    ])
  const { manifest, files } = snowFiles({ ...input, ...result }, params, values.case)
  const totals = manifest.totalsKg
  await mkdir(values.out)
  const save = (name, data) => writeFile(join(values.out, name), data)
  for (const entry of Object.values(manifest.files)) {
    const bytes = files[entry.file]
    entry.sha256 = createHash('sha256').update(bytes).digest('hex')
    await save(entry.file, bytes)
  }
  await save('manifest.json', JSON.stringify(manifest, null, 2))
  const view = await readFile(new URL('./snow-view.html', import.meta.url), 'utf8')
  const packed = Buffer.alloc(n * n * 8)
  for (let i = 0; i < n * n; i++) {
    packed.writeInt16LE(Math.round(heightM[i] * 20), 8 * i)
    for (const [j, h] of [mass[i], result.snowKgM2[i], result.persistentSnowKgM2[i]].entries())
      packed.writeUInt16LE(Math.round(4000 * Math.log1p(h)), 8 * i + 2 + 2 * j)
  }
  await save(
    'index.html',
    view
      .replace('SNOW_DATA', packed.toString('base64'))
      .replace('SNOW_CASE', values.case + ' · seed ' + seed + ' · tick ' + tick),
  )
  console.log({ scenario: values.case, sampledMs, totalsKg: totals, times })
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await buildSnow(process.argv.slice(2))
