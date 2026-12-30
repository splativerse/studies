import { banding } from '../src/banding.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { unzipSync } from 'three/addons/libs/fflate.module.js'
import { defaults, check, titan } from '../src/model.js'
import { configure, proportions, air, carrier, gases } from '../src/gases.js'
import { bulk } from '../src/bulk.js'
import { column } from '../src/parcel.js'
import { cloud } from '../src/volume.js'
import { generate, layers } from '../src/system.js'
import { cellVolume } from '../src/cell.js'
import { projectBodies, interior, refine } from '../src/bodies.js'
import { freeFit, reconstruct, adaptive } from '../src/gaussian.js'
import { packet } from '../src/packet.js'
import { restore } from '../src/atlas.js'

const near = (x, y, tolerance = 1e-6) => assert.ok(Math.abs(x - y) < tolerance, x + ' vs ' + y)
const sum = (a) => a.reduce((x, y) => x + y, 0)
const recipe = {
  tool: 'Atmos systems',
  version: 1,
  type: 0,
  minutes: 30,
  coupled: true,
  seed: 1729,
  params: { ...defaults, solar: 30 },
  layers: { ...layers, low: 0 },
}
test('ratios normalize by mole or mass and remain sweepable', () => {
  const p = configure(defaults, { N2: 3, O2: 1 }, 'O2')
  const mass = configure(defaults, { N2: 3 * gases.N2[2], O2: gases.O2[2] }, 'O2', true)
  near(carrier(p).mass, carrier(mass).mass)
  near(proportions(p).N2, 0.75)
  near(proportions({ ...p, mix: 55 }).N2, 0.45)
  assert.throws(() => configure(defaults, { N2: 0 }, 'N2'))
  assert.throws(() => configure({ ...defaults, ...titan }, { N2: 90, CH4: 10 }, 'N2'))
  assert.throws(() => check(0, { ...p, planet: { bond: 120 } }))
  assert.throws(() => check(0, { ...p, blend: { gas: 'bad', rest: { He: 2 } } }))
})
test('bulk density, heat capacities and column mass use distinct dry and wet compositions', () => {
  const p = configure(defaults, air, 'CO2')
  const a = bulk(p),
    b = bulk({ ...p, mix: 85 })
  near(a.dryMolar, 28.966, 0.001)
  near(a.dryCp - a.dryCv, 8314.462618 / a.dryMolar)
  near(a.density, column(p).density)
  near(a.column, (p.pressure * 100) / p.gravity)
  assert.ok(a.molar < a.dryMolar && b.density > a.density && a.meanT > 200 && a.meanT < 300)
  near(a.equilibrium, 254.58, 0.01)
  near(bulk({ ...p, planet: { ...a.planet, bond: 100 } }).equilibrium, 0)
  near(bulk({ ...p, planet: { ...a.planet, radiusKm: 2 * a.planet.radiusKm } }).airMass / a.airMass, 4)
  assert.ok(column(p).depth !== column({ ...p, mix: 85 }).depth)
})
test('isolated field is independent of the overview, follows shear, and retains a hierarchy of scales', () => {
  const scene = generate(recipe)
  assert.equal(scene.parts.length, 0)
  const v = cellVolume(scene, 0, 48)
  assert.ok(sum(v.sigma) > 0)
  assert.ok(new Set(v.bodies.map((b) => b.width)).size > 30)
  assert.ok(v.bodies.some((b) => b.length > b.width * 1.1))
  const still = cellVolume(
    generate({ ...recipe, layers: { ...recipe.layers, wind: 0 }, params: { ...recipe.params, shear: 0 } }),
    0,
    48,
  )
  assert.ok(still.bodies.every((b) => b.slope === 0 && b.length === b.width))
  assert.notDeepEqual(v.sigma, still.sigma)
  assert.notDeepEqual(v.sigma, cellVolume(generate({ ...recipe, minutes: 0 }), 0, 48).sigma)
  const saved = v.sigma.slice()
  const soft = projectBodies(v, 'compact', 1)
  const hard = projectBodies(v, 'compact', 4)
  const detail = refine(v, soft, 60)
  assert.ok(detail.bands.length === 3 && detail.fitted.length > soft.fitted.length)
  assert.notDeepEqual(soft.sigma, hard.sigma)
  for (const approx of [soft, hard, detail, projectBodies(v, 'gaussian')]) {
    near(sum(approx.sigma) / sum(v.sigma), 1)
    assert.ok(approx.sigma.every((x) => x >= 0 && Number.isFinite(x)))
  }
  assert.deepEqual(saved, v.sigma)
  const lamp = interior(v, [24, 24, 24])
  assert.ok(lamp.tau.every((x) => x >= 0 && Number.isFinite(x)))
  assert.equal(lamp.tau[24 + 48 * (24 + 48 * 24)], 0)
})
test('frontal wrap and tail vary by seed and extend away from the low', () => {
  const a = generate({ ...recipe, type: 5, minutes: 0 }),
    b = generate({ ...recipe, type: 5, minutes: 0, seed: 7 })
  assert.notDeepEqual(a.cells[1].x, b.cells[1].x)
  assert.ok(a.cells.some((c) => Math.hypot(c.x, c.z) < 100))
  assert.ok(a.cells.some((c) => c.z > 750 && c.x < 0))
  assert.ok(a.cells.some((c) => c.z < 0 && c.x > 800))
})
test('free mixture reduces axial striping at 35% humidity and exports without a block grid', async () => {
  const v = cloud(1729, { ...recipe.params, rh: 35, lift: 4, lapse: 9.5 }, 96)
  const f = freeFit(v)
  const reconstructed = reconstruct(v, f)
  near(sum(reconstructed.sigma) / sum(v.sigma), 1)
  const rough = (u) => {
    const rows = new Float64Array(v.n)
    for (let i = 0; i < u.sigma.length; i++) rows[Math.floor(i / v.n) % v.n] += u.sigma[i] - v.sigma[i]
    let total = 0
    for (let y = 1; y < v.n - 1; y++) total += Math.abs(rows[y - 1] - 2 * rows[y] + rows[y + 1])
    return total
  }
  const baseline = adaptive(v)
  const matched = freeFit(v, true)
  assert.equal(matched.count, baseline.count)
  assert.equal(matched.block, -2)
  const blocked = reconstruct(v, baseline)
  const old = banding(v, blocked)
  const improved = banding(v, reconstructed)
  assert.ok(improved.every((x, i) => x < old[i]))
  const stripes = rough(blocked)
  assert.ok(rough(reconstructed) < 0.2 * stripes)
  assert.ok(rough(reconstruct(v, matched)) < 0.2 * stripes)
  const files = unzipSync(await packet(v, f, undefined, 24))
  assert.ok(!files['blocks.u16'])
  assert.equal(files['gaussians.f32'].length, f.count * 40)
  assert.equal(restore(JSON.parse(new TextDecoder().decode(files['recipe.json']))).block, -1)
  assert.equal(freeFit(cloud(1, { ...defaults, lift: 0 }, 24)).count, 0)
})
test('local horizontal bands are visible even if the whole layer sums cancel', () => {
  const n = 24
  const v = { n, sigma: new Float32Array(n ** 3).fill(1) }
  const u = {
    sigma: v.sigma.map((_, i) => 1 + (Math.floor(i / n) % 2 ? 1 : -1) * (i % n < n / 2 ? 0.5 : -0.5)),
  }
  assert.deepEqual(banding(v, v), [0, 0, 0])
  const [x, y, z] = banding(v, u)
  assert.ok(y > 1 && x < 0.1 && z === 0)
})

test('a tropopause-limited energetic tower spreads a crown with curved and ordinary fitted bodies', () => {
  const params = { ...recipe.params, temp: 31, rh: 89, lapse: 8.3, cap: 9, lift: 1.4, width: 3 }
  const v = cellVolume(generate({ ...recipe, params }), 0, 64)
  assert(v.anvil?.length > 3000)
  const g = projectBodies(v, 'gaussian'),
    hybrid = projectBodies(v, 'bezier')
  assert(hybrid.fitted.some((b) => b.bow && b.weight > 0))
  assert(hybrid.fitted.some((b) => !b.bow && b.weight > 0))
  near(sum(hybrid.sigma) / sum(v.sigma), 1)
  assert.notDeepEqual(hybrid.sigma, g.sigma)
  const dry = cellVolume(generate({ ...recipe, params: { ...params, rh: 35, lapse: 4, cap: 2 } }), 0, 32)
  assert.equal(dry.anvil, null)
})
