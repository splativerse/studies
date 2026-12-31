import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { cpus } from 'node:os'
import assert from 'node:assert/strict'
import { createFlow, width, stride, height } from '../../../atmos/src/flow.js'
import { png } from '../../../atmos/src/packet.js'
import { labPreset } from '../../src/catalogue.js'
import { experiment } from '../../src/model.js'
import { render } from '../../src/render.js'
import { projector, weights } from '../../../atmos/src/projection.js'

const out = process.argv[2] ?? 'out/spectral'
mkdirSync(out, { recursive: true })
const save = (name, data) => writeFileSync(join(out, name), data)
const worlds = {
  earth: {
    ...labPreset('Mixed coast'),
    jets: 'trades',
    systems: 'paired',
    coverage: 70,
    temperature: 15,
    gravity: 9.81,
    launchHpa: 1013,
  },
  jupiter: labPreset('Narrow jets'),
}
const variants = ['burgers', 'filtered', 'projected']
const create = (variant) =>
  variant === 'burgers' ? undefined : projector({ project: variant === 'projected' })
const round = (v) => Number(v.toPrecision(5))
function stats({ field, sites, count }, baseline) {
  let square = 0,
    speed = 0,
    lift = 0,
    delta = 0
  for (let i = 0; i < width * height; i++) {
    const k = i * stride,
      w = weights[Math.floor(i / width)] / width
    square += w * field.data[k + 5] ** 2
    lift += w * field.data[k + 6]
    for (let c = 0; c < 3; c++) {
      speed += w * field.data[k + c] ** 2
      delta += w * (field.data[k + c] - baseline.field.data[k + c]) ** 2
    }
  }
  let gained = 0,
    lost = 0,
    retyped = 0
  for (const site of sites) {
    const old = baseline.sites[site.id]
    assert.equal(old.seed, site.seed)
    assert.deepEqual(old.xyz, site.xyz)
    if (!site.recipe && old.recipe) lost++
    else if (site.recipe && !old.recipe) gained++
    else if (site.kind !== old.kind) retyped++
  }
  return {
    cloudy: count,
    gained,
    lost,
    retyped,
    rmsConvergencePerMillionSeconds: round(Math.sqrt(square) * 1e6),
    meanGridLiftKm: round(lift),
    rmsSpeedMS: round(Math.sqrt(speed)),
    rmsChangeMS: round(Math.sqrt(delta)),
  }
}
function benchmark(settings) {
  const runs = Object.fromEntries(variants.map((v) => [v, { cold: [], step: [] }]))
  const median = (values) => round(values.sort((a, b) => a - b)[Math.floor(values.length / 2)])
  // Rotate method order. Discard a warmup, then measure the same seek and
  // uninterrupted full history period. Exclude solver construction and rendering.
  for (let i = -1; i < 5; i++)
    for (let j = 0; j < 3; j++) {
      const name = variants[(j + i + 3) % 3]
      const flow = createFlow(settings, create(name))
      const start = performance.now()
      flow('fluid', 64)
      const split = performance.now()
      for (let t = 65; t <= 88; t++) flow('fluid', t)
      const end = performance.now()
      if (i >= 0) {
        runs[name].cold.push(split - start)
        runs[name].step.push((end - split) / 24)
      }
    }
  return Object.fromEntries(
    variants.map((name) => [name, { seekMs: median(runs[name].cold), stepMs: median(runs[name].step) }]),
  )
}
const report = { cpu: cpus()[0].model, node: process.version, worlds: {} }
for (const [world, p] of Object.entries(worlds)) {
  p.projectionPct = p.eddyPct = 0
  const base = experiment(p)
  const rows = []
  let settings
  const camera = world === 'earth' ? [0, 10] : [0, 0]
  for (const seed of [1729, 42, 509]) {
    const solvers = variants.map((v) =>
      experiment({ ...p, seed }, { terrain: base.terrain, source: base.source, projectVelocity: create(v) }),
    )
    for (const tick of [64, 72, 1000000]) {
      const sides = solvers.map((m) => m.frame(tick)[1])
      const samples = Object.fromEntries(sides.map((s, i) => [variants[i], stats(s, sides[0])]))
      samples.projectedVsFiltered = stats(sides[2], sides[1])
      rows.push({ seed, tick, samples })
      if (seed !== 1729 || tick !== 64) continue
      settings = sides[0].field.settings
      console.log(world, samples)
      for (const [i, side] of sides.entries()) {
        for (const [key, layer, zoom] of [
          ['orbit', 'cloud', 1],
          ['detail', 'cloud', 3],
          ['front', 'front', 1],
        ]) {
          const rgba = render(side.field, 512, camera[0], layer, camera[1], zoom)
          save([world, variants[i], key].join('-') + '.png', png(rgba, 512))
        }
      }
    }
  }
  const timing = benchmark(settings)
  console.log(world, timing)
  report.worlds[world] = { params: p, camera, rows, timing }
  save('report.json', JSON.stringify(report, null, 2) + '\n')
}
