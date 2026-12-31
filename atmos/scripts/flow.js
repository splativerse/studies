// Run directly from the repository root. No browser, device or server required.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { climate, createFlow, channels, width, height, seconds, radiusM, sample } from '../src/flow.js'
import { cloud } from '../src/volume.js'
import { camera, render, light } from '../src/render.js'
import { weather, siteCount } from '../src/weather.js'
import { globe } from '../src/globe.js'
import { png } from '../src/packet.js'
import { experiment } from './flow-bench.js'

const settings = { ...climate, projectionPct: 0, eddyPct: 0 }
const options = Object.fromEntries(
  [...Object.keys(settings), 'tick', 'out', 'size', 'longitude', 'site'].map((k) => [k, { type: 'string' }]),
)
const { values: args } = parseArgs({ options: { ...options, bench: { type: 'boolean' } } })
for (const key of Object.keys(settings)) if (args[key] !== undefined) settings[key] = Number(args[key])
const tick = Number(args.tick ?? 64),
  n = Number(args.size ?? 480),
  lon = Number(args.longitude ?? 0)
if (!Number.isInteger(n) || n < 96 || n > 1536 || !Number.isFinite(lon) || Math.abs(lon) > 360)
  throw Error('Invalid size or longitude')
const id = Number(args.site ?? 152)
if (!Number.isInteger(id) || id < 0 || id >= siteCount) throw Error('Invalid site number')
const volumes = []
const out = args.out ?? 'out/atmos-flow'
const frame = createFlow(settings)
const save = (file, content) => writeFileSync(join(out, file), content)
const json = (file, data) => save(file, JSON.stringify(data, null, 2) + '\n')
const compare = {}
for (const mode of ['analytic', 'fluid']) {
  const field = frame(mode, tick)
  const sites = weather(field).sites()
  mkdirSync(out, { recursive: true })
  const binary = Buffer.alloc(field.data.byteLength)
  field.data.forEach((v, i) => binary.writeFloatLE(v, 4 * i))
  save(mode + '.f32', binary)
  const probe = sites[id].xyz
  json(mode + '.json', {
    format: 'atmos-flow',
    version: 1,
    mode,
    settings,
    tick,
    secondsPerTick: seconds,
    radiusM,
    width,
    height,
    channels,
    file: mode + '.f32',
    encoding: 'float32 little endian, channels then longitude then latitude, fastest first',
    frame:
      'X at longitude 0, north +Y, east toward +Z. Longitude i*360/width. Latitude -90+j*180/(height-1).',
    probe,
    expected: Array.from(sample(field, ...probe)),
  })
  json(mode + '-sites.json', sites)
  const site = sites[id]
  if (site.recipe) {
    const name = mode + '-site-' + id
    json(name + '.json', site.recipe)
    if (args.site !== undefined)
      volumes.push({ name, v: cloud(site.seed, site.recipe.params, site.recipe.resolution) })
  }
  console.log(mode, 'site', id, site.kind)
  save(mode + '.png', png(globe(field, n, (lon * Math.PI) / 180), n))
  const kinds = {}
  for (const site of sites) kinds[site.kind] = (kinds[site.kind] ?? 0) + 1
  compare[mode] = sites
  console.log(mode, kinds)
}
// Keep both close views at one scale even if the cloud types differ.
const span = Math.max(0, ...volumes.flatMap(({ v }) => v.extent))
for (const { name, v } of volumes) {
  const cam = camera(v, 0.18, 0.21, 1, span)
  const size = Math.min(n, 512)
  save(name + '.png', png(render(v, light(v), cam, size), size))
}
let placed = 0,
  retyped = 0
compare.analytic.forEach((a, i) => {
  const b = compare.fluid[i]
  if (Boolean(a.recipe) !== Boolean(b.recipe)) placed++
  else if (a.kind !== b.kind) retyped++
})
console.log({ tick, placed, retyped, out })
if (args.bench) json('bench.json', experiment(settings, tick))
