import test from 'node:test'
import assert from 'node:assert/strict'
import { unzipSync } from 'three/addons/libs/fflate.module.js'
import { defaults, giant, titan, check, studies } from '../src/model.js'
import { configure } from '../src/gases.js'
import { bulk } from '../src/bulk.js'
import { column } from '../src/parcel.js'
import { layers, terrain, generate } from '../src/system.js'
import { cellVolume, fieldFor } from '../src/cell.js'
import { groupZip } from '../src/groups.js'
const recipe = (params) => ({
  tool: 'Atmos systems',
  version: 1,
  type: 0,
  minutes: 30,
  coupled: true,
  seed: 1729,
  params: { ...defaults, solar: 30, ...params },
  layers: { ...layers, low: 0 },
})
const sum = (a) => a.reduce((x, y) => x + y, 0)
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' vs ' + b)
test('source mass and heating use the same pressure interval for any gas', () => {
  for (const medium of [defaults, titan, giant, configure(defaults, { N2: 70, H2: 30 }, 'H2')]) {
    const p = { ...defaults, ...medium, source: 'pressure', feedPercent: 2, heat: 5 }
    const s = column(p)
    near(s.source.massKgM2, (p.pressure * 2) / p.gravity)
    near(s.source.gradientHpaKm, -10 * s.density * p.gravity)
    near(s.deltaT, bulk(p).launchHeating)
    near(column({ ...p, feedPercent: 4 }).deltaT, s.deltaT / 2)
    near(column({ ...p, source: 'surface' }).source.equivalentDepthM, 250)
    assert.equal(column({ ...p, lift: 0, heat: 0, solar: 0 }).depth, 0)
  }
  assert.throws(() => check(7, { ...defaults, source: 'unknown' }))
  for (const feedPercent of [0, 11, NaN]) assert.throws(() => check(7, { ...defaults, feedPercent }))
})
test('a detached source bypasses terrain and records fallout through the launch level', () => {
  const r = recipe({ ...giant, lift: 4, vertical: 3 })
  r.layers.relief = 2
  const a = terrain(r, -4, 0)
  assert.equal(a.ground, 0)
  assert.equal(a.orographic, 0)
  const scene = generate(r)
  const v = (scene.reference = cellVolume(scene, 0, 48))
  assert.ok(v.foot.baseHpa < giant.pressure && v.foot.baseM > 0)
  assert.equal(v.state.source.source, 'pressure')
  for (let i = 0; i < v.sigma.length; i++) {
    const y = v.origin[1] + ((Math.floor(i / v.n) % v.n) + 0.5) * v.step[1]
    if (y < v.foot.baseM) assert.equal(v.sigma[i], 0)
  }
  const zip = unzipSync(groupZip(scene, { x: 0, z: 0, site: 0, profile: 'bezier', subdivision: 0.5 }))
  const json = (name) => JSON.parse(new TextDecoder().decode(zip[name + '.json']))
  const cell = json('cell'),
    event = json('precipitation')
  assert.deepEqual(cell.source, v.state.source)
  assert.deepEqual(cell.foot, v.foot)
  assert.equal(cell.subdivision, 0.5)
  assert.ok(cell.bodies.some((b) => b.subdivision && b.weight > 0))
  assert.equal(event.boundary, 'pressure')
  assert.equal(event.impactJm2, null)
  assert.ok(Number.isFinite(event.crossingKineticJm2))
  assert.deepEqual(cellVolume(generate(json('recipe')), 0, 48).sigma, v.sigma)
})
test('the pressure source changes the cloud foot even with identical heating and lift', () => {
  const surface = cellVolume(generate(recipe({ solar: 0 })), 0, 64)
  const free = cellVolume(generate(recipe({ solar: 0, source: 'pressure' })), 0, 64)
  near(surface.foot.baseM, free.foot.baseM)
  assert.ok(surface.foot.radiusM > free.foot.radiusM)
  assert.notDeepEqual(surface.sigma, free.sigma)
})
test('adaptive hybrid caches by budget and improves density and clear-air leakage for seeded examples', () => {
  for (const p of [{}, titan, giant, studies['Towering cumulus'][0]]) {
    const v = cellVolume(generate(recipe(p)), 0, 64)
    const before = v.sigma.slice()
    const fit = (subdivision) => fieldFor(v, { profile: 'bezier', hardness: 2, subdivision })
    const base = fit(0)
    const f = fit(0.5)
    assert.equal(f, fit(0.5))
    assert.ok(f.fitted.length > base.fitted.length && f.fitted.length <= 1.5 * base.fitted.length)
    assert.ok(f.fitted.every((b) => Number.isFinite(b.weight) && b.weight >= 0))
    if (v.anvil)
      assert.ok(
        f.fitted.some((b) => b.subdivision && b.bow && b.weight && Number.isFinite(b.pitch + b.cubic)),
      )
    near(sum(f.sigma) / sum(v.sigma), 1)
    const error = (a) => a.sigma.reduce((s, x, i) => s + (v.sigma[i] - x) ** 2, 0)
    const spill = (a) => a.sigma.reduce((s, x, i) => s + (v.sigma[i] ? 0 : x), 0)
    assert.ok(error(f) < error(base))
    assert.ok(spill(f) < spill(base))
    assert.deepEqual(v.sigma, before)
    assert.deepEqual(fit(0).sigma, base.sigma)
  }
})
