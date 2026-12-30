import test from 'node:test'
import assert from 'node:assert/strict'
import { cloud } from '../src/volume.js'
import { defaults, giant, titan } from '../src/model.js'
import { coldFront, frontalAir, front } from '../src/front.js'
import { generate, layers, validate } from '../src/system.js'
import { cellVolume } from '../src/cell.js'
import { raster } from '../src/maps.js'
import { regionalShadow, volumeShadow, receiver } from '../src/receiver.js'
import { groupZip } from '../src/groups.js'
import { unzipSync } from 'three/addons/libs/fflate.module.js'

const recipe = {
  tool: 'Atmos systems',
  version: 1,
  type: coldFront,
  seed: 1729,
  coupled: true,
  minutes: 30,
  layers: { ...layers, low: 0 },
  params: { ...defaults, ...frontalAir, seededSize: true },
  growth: true,
  contrast: 8,
}
test('cloud shape, physical size and weather use separate repeatable streams', () => {
  const p = { ...defaults, seededSize: true, shapeSeed: 0, sizeSeed: 46 }
  const ref = cloud(10, p, 32)
  const shape = cloud(10, { ...p, shapeSeed: 451 }, 32)
  const size = cloud(10, { ...p, sizeSeed: 9 }, 32)
  assert.deepEqual(cloud(144, p, 32).sigma, ref.sigma)
  assert.deepEqual(shape.extent, ref.extent)
  assert.notDeepEqual(shape.sigma, ref.sigma)
  assert.notEqual(size.extent[0], ref.extent[0])
  assert.equal(size.form.shapeSeed, ref.form.shapeSeed)
  assert.deepEqual(ref.state, size.state)
  assert.equal(cloud(10, defaults, 12).form.scale, 1)
  assert.notEqual(cloud(1, recipe.params, 12).form.widthKm, cloud(2, recipe.params, 12).form.widthKm)
  for (const x of [{ shapeSeed: -1 }, { sizeSeed: 0.4 }, { sizeSeed: 4294967296 }, { seededSize: 'yes' }])
    assert.throws(() => cloud(0, { ...p, ...x }, 12))
})

test('the same site keeps its identity and strength across density fields and regional geometry', () => {
  const run = (params) =>
    generate({ ...recipe, type: 1, params: { ...defaults, seededSize: true, ...params } })
  const a = run({}),
    b = run({ shapeSeed: 412 }),
    c = run({ sizeSeed: 513 })
  const weather = (s) => s.evolution.sites.map(({ form, ...site }) => site)
  assert.deepEqual(weather(a), weather(b))
  assert.deepEqual(weather(a), weather(c))
  assert.notDeepEqual(a.parts, b.parts)
  assert.notDeepEqual(a.parts, c.parts)
  const { site } = a.cells[0]
  const v = cellVolume(a, site, 30),
    shape = cellVolume(b, site, 30),
    size = cellVolume(c, site, 30)
  assert.deepEqual(v.form, a.evolution.sites[site].form)
  assert.deepEqual(v.extent, shape.extent)
  assert.notDeepEqual(shape.sigma, v.sigma)
  assert.notEqual(size.extent[0], v.extent[0])
  assert.equal(v.form.shapeSeed, size.form.shapeSeed)
  assert.ok(new Set(a.cells.map((c) => a.evolution.sites[c.site].form.widthKm)).size > 1)
})

test('a moving front activates fixed sites only where parcels reach saturation', () => {
  const run = (overrides) => generate({ ...recipe, ...overrides })
  assert.equal(run({ minutes: 0 }).cells.length, 0)
  assert.equal(run({ contrast: 0 }).cells.length, 0)
  const early = run({ minutes: 10 }),
    late = run({ minutes: 40 })
  const mean = (s) => s.cells.reduce((n, a) => n + a.x, 0) / s.cells.length
  assert.ok(mean(late) - mean(early) > 20)
  assert.ok(
    early.evolution.sites.some((s) => s.stage === 'Growing' && s.depth > 0 && s.depth < s.potentialKm),
  )
  assert.ok(late.evolution.sites.some((s) => s.stage === 'Dissipated' && s.onsetMin > 0 && !s.depth))
  assert.ok(run({ params: { ...recipe.params, rh: 35 } }).cells.length < early.cells.length / 2)
  assert.ok(front(recipe, 0).speed > front({ ...recipe, contrast: 4 }, 0).speed)
  assert.ok(front(recipe, 0).speed > front({ ...recipe, layers: { ...layers, mixed: 1 } }, 0).speed)
  for (const [i, s] of early.evolution.sites.entries()) {
    const t = late.evolution.sites[i]
    assert.equal(s.x, t.x)
    assert.deepEqual(s.form, t.form)
    if (s.onsetMin != null) assert.equal(s.onsetMin, t.onsetMin)
    assert.ok(t.depth <= t.potentialKm + 1e-10)
  }
  for (const k of ['energy', 'inventory'])
    assert.ok(Math.abs(late.evolution.after[k] / late.evolution.before[k] - 1) < 1e-10)
  for (const bad of [{ contrast: 17 }, { growth: 0 }, { minutes: 3 }])
    assert.throws(() => validate({ ...recipe, ...bad }))
})

test('growth can start clear in a single cell, and a two-minute recipe replays from a ZIP', () => {
  for (const fluid of [defaults, giant, titan]) {
    const scene = generate({ ...recipe, type: 0, minutes: 0, params: { ...defaults, ...fluid } })
    assert.ok(!cellVolume(scene, 0, 16).sigma.some(Boolean))
  }
  const s = generate({ ...recipe, minutes: 12, params: { ...recipe.params, sizeSeed: 0, shapeSeed: 8 } })
  const files = unzipSync(groupZip(s, { x: 0, z: 0, span: 108, floor: true }))
  const saved = (name) => JSON.parse(new TextDecoder().decode(files[name + '.json']))
  assert.deepEqual(generate(saved('recipe')).parts, s.parts)
  assert.deepEqual(saved('exchange').sites[0].form, s.evolution.sites[0].form)
})

test('both shadow projectors use slanted optical depth and the correct lower boundary', () => {
  const n = 12,
    sigma = new Float32Array(n ** 3)
  sigma[5 + n * (6 + 5 * n)] = 0.01
  const v = { origin: [-550, 350, -550], step: [100, 100, 100], n, sigma }
  const shadow = volumeShadow(v, 0, 45)
  assert.ok(Math.abs(shadow(1000, 0) - Math.SQRT2) < 1e-5)
  assert.equal(shadow(0, 0), 0)
  assert.ok(volumeShadow(v, -1200, 45)(2200, 0) > 1)
  assert.ok(volumeShadow(v, 0, 80)(1000, 0) < 1e-6)
  assert.equal(receiver(defaults, 1, v).floor, 0)
  assert.equal(receiver({ ...defaults, ...giant }, 1, v).floor, -1200)
  const scene = {
    recipe: { params: { sun: 45 } },
    parts: [{ x: 0, y: 1, z: 0, a: 0.2, b: 0.05, c: 0.6, peak: 1 }],
  }
  const region = regionalShadow(scene, { cx: 0, cz: 0, span: 8 }, 0)
  assert.ok(region(1000, 0) > 1 && region(0, 0) < 0.01)
})

test('shadow controls preserve analytical sections and optical depths', () => {
  const s = generate(recipe)
  const view = { cx: 0, cz: 0, span: 108, level: 2, x: 0, z: 0 }
  const map = (floor, section = false) => raster(s, { ...view, floor }, 64, 64, section)
  assert.deepEqual(map(false).tau, map(true).tau)
  assert.notDeepEqual(map(false).pixels, map(true).pixels)
  assert.deepEqual(map(false, true), map(true, true))
})
