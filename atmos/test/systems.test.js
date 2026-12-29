import test from 'node:test'
import assert from 'node:assert/strict'
import { unzipSync } from 'three/addons/libs/fflate.module.js'
import { column, heating, medium } from '../src/parcel.js'
import { defaults, giant, titan } from '../src/model.js'
import { systems, validate, sounding, terrain, layers, generate } from '../src/system.js'
import { groupZip } from '../src/groups.js'
import { raster } from '../src/maps.js'
import { cloud } from '../src/volume.js'
import { adaptive, reconstruct } from '../src/gaussian.js'
import { restore } from '../src/atlas.js'
import { inventory } from '../src/rain.js'
import { packet } from '../src/packet.js'
const recipe = {
  tool: 'Atmos systems',
  version: 1,
  type: 1,
  minutes: 30,
  coupled: true,
  params: { ...defaults, solar: 30 },
  seed: 1729,
  layers,
}
const near = (x, y, tol = 1e-8) => assert.ok(Math.abs(x - y) < tol, x + ' vs ' + y)
test('stellar energy couples illumination to ascent with an explicit uncoupled control', () => {
  const p = { ...defaults, lift: 0, sun: 30, flux: 1000, solar: 40, albedo: 20, lapse: 9.5 }
  near(heating(p).stellar, 160)
  near(heating({ ...p, albedo: 100 }).stellar, 0)
  assert.ok(column(p).depth > 0)
  assert.equal(column({ ...p, flux: 0 }).depth, 0)
  assert.equal(column({ ...p, solar: 0 }).depth, 0)
})
test('hydrostatic gradient, central low and layers', () => {
  const profile = sounding(recipe, 0, 0)
  near(profile[0].hPa, 992)
  near(profile[0].vertical, -10 * recipe.params.gravity * profile[0].rho)
  assert.ok(profile[150].kelvin > profile[120].kelvin)
  assert.ok(profile.slice(1).every((v, i) => v.hPa < profile[i].hPa))
  const high = generate({ ...recipe, layers: { ...layers, trop: 5 } })
  assert.ok(high.highest <= 5.00001)
})
test('windward and lee, vertical wind and shear bearing', () => {
  const r = { ...recipe, layers: { ...layers, wind: 10, relief: 2 } }
  assert.ok(terrain(r, -4, 0).orographic > 0)
  assert.ok(terrain({ ...r, params: { ...r.params, bearing: 180 } }, -4, 0).orographic < 0)
  assert.equal(column({ ...defaults, vertical: -4 }).depth, 0)
  assert.ok(column({ ...defaults, lift: 0, vertical: 3 }).depth > 0)
  assert.notDeepEqual(cloud(31, defaults, 24).sigma, cloud(31, { ...defaults, bearing: 90 }, 24).sigma)
})
test('system geometry, exchange, replay, empty systems and non-Earth media', () => {
  for (const type of systems.keys()) {
    const r = { ...recipe, type }
    const s = generate(r)
    assert.ok(s.cells.length > 0)
    assert.ok(s.parts.every((a) => Number.isFinite(a.mass) && a.mass > 0))
    assert.equal(
      s.cells.reduce((n, c) => n + c.count, 0),
      s.parts.length,
    )
    const { before, after } = s.evolution
    for (const k of ['inventory', 'energy']) near(before[k] / after[k], 1)
  }
  const scene = generate(recipe)
  assert.deepEqual(generate(recipe), scene)
  assert.ok(scene.evolution.edges > 0)
  assert.notDeepEqual(scene.parts, generate({ ...recipe, coupled: false }).parts)
  assert.equal(generate({ ...recipe, params: { ...defaults, lift: 0, rh: 35 } }).parts.length, 0)
  for (const extra of [titan, giant]) {
    const result = generate({ ...recipe, params: { ...defaults, ...extra } })
    assert.ok(
      result.evolution.sites.every(
        (a) => Number.isFinite(a.lower + a.upper + a.vapor + a.liquid) && a.vapor >= 0 && a.liquid >= 0,
      ),
    )
  }
  assert.ok(medium(giant).epsilon > 1)
  assert.throws(() => validate({ ...recipe, minutes: 31 }))
  assert.throws(() => validate({ ...recipe, type: 100 }))
})
test('group projection and interchange use the same mass and membership', () => {
  const scene = generate(recipe)
  const view = { cx: 0, cz: 0, x: 0, z: 0, span: scene.span, level: 3 }
  const overhead = raster(scene, view, 128, 128)
  assert.ok(overhead.tau.some((x) => x > 0))
  assert.notDeepEqual(overhead.tau, raster(scene, { ...view, tilt: 60 }, 128, 128).tau)
  const data = unzipSync(groupZip(scene, view))
  const rows = new Float32Array(data['gaussians.f32'].buffer)
  assert.equal(rows.length, scene.parts.length * 10)
  near(rows.reduce((sum, v, i) => sum + (i % 10 === 9 ? v : 0), 0) / scene.total, 1, 1e-6)
  assert.deepEqual(JSON.parse(new TextDecoder().decode(data['recipe.json'])), recipe)
})
test('adaptive fit reduces budget and conserves liquid independently of the drop radius', async () => {
  const v = cloud(1729, defaults, 48)
  const f = adaptive(v)
  assert.equal(f.count, Math.ceil(f.fixed * 0.28))
  const ref = inventory(v),
    fit = inventory(reconstruct(v, f))
  near(ref.liquid_kg / fit.liquid_kg, 1, 1e-6)
  near(ref.liquid_kg / inventory(cloud(1729, { ...defaults, radius: 24 }, 48)).liquid_kg, 1)
  assert.ok(ref.warm_conversion_kg > 0 && ref.warm_conversion_kg < ref.liquid_kg)
  assert.equal(inventory(cloud(1729, { ...defaults, ...titan }, 24)).warm_conversion_kg, null)
  assert.equal(adaptive(cloud(1, { ...defaults, lift: 0 }, 24)).count, 0)
  const data = unzipSync(await packet(v, f, undefined, 24))
  assert.equal(data['sizes.u16'].length, f.count * 6)
  const spec = JSON.parse(new TextDecoder().decode(data['recipe.json']))
  assert.equal(restore({ ...spec, resolution: 96 }).block, 0)
})
