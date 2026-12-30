import test from 'node:test'
import assert from 'node:assert/strict'
import { unzipSync } from 'three/addons/libs/fflate.module.js'
import { defaults, studies, keys, titan, check, controlsFor } from '../src/model.js'
import { column, moist, dry, lcl, saturation, medium } from '../src/parcel.js'
import { cloud, overhead } from '../src/volume.js'
import { fit, reconstruct } from '../src/gaussian.js'
import { render, light, camera, transmissionError, error } from '../src/render.js'
import { split, sampleRecipe, packet } from '../src/packet.js'
import { atlas, recipe, restore } from '../src/atlas.js'
const near = (actual, target, tol) =>
  assert.ok(Math.abs(actual - target) <= tol, actual + ' differs from ' + target)
const total = (a) => a.reduce((x, y) => x + y, 0)
const cold = { ...defaults, ...titan }

test('MetPy lcl example, 33 °C over 28 °C dew point at 943 hPa', () => {
  const p = lcl(306.15, 94300, saturation(301.15) / saturation(306.15))
  near(p / 100, 877.033549, 1)
  near(dry(306.15, p, 94300) - 273.15, 26.7591908, 0.05)
})
test('MetPy moist_lapse example, 5 °C at 925 hPa', () => {
  let T = 278.15,
    p = 92500
  for (const [target, celsius] of [
    [850, 0.99635104],
    [700, -8.88958079],
    [500, -28.38862857],
    [300, -60.12003999],
    [200, -83.34321585],
  ]) {
    while (p > target * 100) {
      T = moist(T, p, p - 50)
      p -= 50
    }
    near(T - 273.15, celsius, 0.03)
  }
})
test('dry, saturated launch, imposed lift, heating and gravity', () => {
  assert.equal(column({ ...defaults, rh: 100 }).base, 0)
  assert.equal(column({ ...defaults, lift: 0 }).depth, 0)
  assert.ok(column({ ...defaults, lift: 0, heat: 550, lapse: 9.5 }).depth > 0)
  assert.ok(column({ ...defaults, gravity: 5 }).base > column(defaults).base)
  assert.ok(column({ ...defaults, mix: 70 }).density > column(defaults).density)
  for (const p of [defaults, cold]) {
    const a = column(p),
      b = column(p, 5)
    near(a.base, b.base, 2)
    near(a.top, b.top, 3)
    assert.ok(a.profile.slice(1).every((x, i) => x.p < a.profile[i].p))
    assert.ok(a.work > 0)
  }
})
test('methane anchors and cutoff', () => {
  near(medium(cold).saturation(90.67), 11690, 0.001)
  near(column(cold).density, 5.04, 0.02)
  const capped = column({ ...cold, temp: 92, lift: 4, rh: 55 })
  assert.equal(capped.stop, 'Liquid model limit')
  assert.equal(capped.depth, 0)
})
test('array shape, coverage, replay and input validation', () => {
  for (const dim of [2, 3, 6, 8]) {
    const state = { seed: 123, n: 2, axes: keys.slice(0, dim), base: defaults }
    const data = recipe(state)
    assert.deepEqual(restore(data), state)
    const samples = data.rows.flat().filter(Boolean)
    assert.equal(new Set(samples.map((p) => JSON.stringify(p))).size, 2 ** dim)
  }
  assert.throws(() => atlas({ seed: 1, n: 2, base: cold, axes: ['temp', 'temp'] }))
  assert.throws(() => check(-1, defaults))
  assert.throws(() => check(0, { ...cold, temp: 26 }))
  for (const [overrides, axes] of Object.values(studies)) {
    const base = { ...defaults, ...overrides }
    for (const p of atlas({ base, axes, n: 3, seed: 42 }).rows.flat().filter(Boolean)) {
      check(42, p)
      const s = column(p)
      assert.ok(Number.isFinite(s.depth + s.work + s.path + s.tau) && s.tau >= 0)
    }
  }
})
test('finite profiles at extreme inputs in both media', () => {
  for (const base of [defaults, cold]) {
    const props = controlsFor(base)
    for (let i = 0; i < 256; i++) {
      const p = { ...base }
      keys.forEach((k, j) => {
        p[k] = props[k][(i >> j % 8) & 1 ? 'max' : 'min']
      })
      const s = column(p)
      assert.ok(s.profile.every((r) => r.water >= 0 && r.vapor >= 0 && Number.isFinite(r.buoyancy)))
      assert.ok(s.depth >= 0 && s.top >= 0 && Number.isFinite(s.tau))
    }
  }
})
test('replay, relighting and inverse dependence on effective radius', () => {
  const a = cloud(0, defaults, 32)
  assert.deepEqual(a.sigma, cloud(0, defaults, 32).sigma)
  assert.notDeepEqual(a.sigma, cloud(1, defaults, 32).sigma)
  const b = cloud(0, { ...defaults, sun: 8, flux: 10 }, 32)
  assert.deepEqual(a.sigma, b.sigma)
  assert.notDeepEqual(light(a).tau, light(b).tau)
  const c = cloud(0, { ...defaults, radius: 24 }, 32)
  near(total(overhead(a)) / total(overhead(c)), 2, 1e-6)
  const image = (v) => render(v, light(v), camera(v), 64)
  assert.equal(error(image(a), image(b)), 0)
  assert.notDeepEqual(image(a), image(b))
})
test('positive definite covariance and mass conservation, including partial blocks', () => {
  for (const base of [defaults, cold]) {
    const v = cloud(1729, base, 33),
      f = fit(v, 4)
    let mass = 0
    for (let i = 0; i < f.rows.length; i += 10) {
      const [a, b, c, d, e, g, m] = f.rows.subarray(i + 3, i + 10)
      assert.ok(
        m > 0 &&
          a > 0 &&
          a * d > b * b &&
          a * (d * g - e * e) + b * (c * e - b * g) + c * (b * e - c * d) > 0,
      )
      mass += m
    }
    const r = reconstruct(v, f)
    near(total(r.sigma) / total(v.sigma), 1, 1e-6)
    near(mass / (total(v.sigma) * v.step.reduce((a, b) => a * b)), 1, 1e-6)
    assert.equal(transmissionError(v, light(v), light(v)), 0)
  }
})
test('clear air exports zero primitives and transparent views', () => {
  const v = cloud(1, { ...defaults, rh: 35, lift: 0.2 }, 16)
  assert.equal(fit(v).count, 0)
  assert.equal(total(render(v, light(v), camera(v), 24)), 0)
})
test('matched pairs, binary layouts and independent seed splits', async () => {
  const v = cloud(1729, defaults, 24),
    f = fit(v)
  const data = unzipSync(await packet(v, f, undefined, 32))
  const m = JSON.parse(new TextDecoder().decode(data['manifest.json']))
  assert.equal(m.split, 'holdout')
  assert.equal(split(101), 'validation')
  assert.equal(split(7), 'train')
  assert.equal(m.frames.length, 12)
  for (const frame of m.frames) {
    assert.equal(frame.transform_matrix.length, 4)
    for (const name of [frame.file_path, frame.comparison])
      assert.deepEqual([...data[name].slice(0, 4)], [137, 80, 78, 71])
  }
  assert.equal(data['extinction.f32'].length, 24 ** 3 * 4)
  assert.equal(data['gaussians.f32'].length, 40 * f.count)
  assert.equal(data['blocks.u16'].length, 6 * f.count)
  assert.deepEqual(restore(sampleRecipe({ ...v, n: 96 }, f)).params, v.params)
})

test('atlas tiles keep independent seeds through weather edits, clear skies and array replay', () => {
  for (const axes of [['rh', 'lift'], ['rh', 'lapse', 'lift'], keys.slice(0, 6), keys.slice(0, 8)]) {
    const spec = { axes, n: axes.length === 3 ? 3 : 2, base: { ...defaults, seededSize: true }, seed: 0 }
    const shared = atlas(spec)
    assert.ok(shared.panels.flat().every((tile) => tile.seed === 0))
    const state = { ...spec, varySeeds: true }
    const varied = atlas(state)
    const cells = varied.panels.flat()
    assert.equal(new Set(cells.map((c) => c.seed)).size, cells.length)
    assert.deepEqual(varied.rows, shared.rows)
    assert.deepEqual(atlas({ ...state, base: { ...spec.base, solar: 60 } }).tileSeeds, varied.tileSeeds)
    assert.notDeepEqual(atlas({ ...state, seed: 1 }).tileSeeds, varied.tileSeeds)
    const saved = JSON.parse(JSON.stringify(recipe(state)))
    for (const { seed, row, col } of cells) assert.equal(saved.tileSeeds[row][col], seed)
    assert.deepEqual(atlas(restore(saved)), varied)
  }
  assert.throws(
    () => restore({ ...recipe({ axes: ['rh', 'lift'], n: 2, seed: 0, base: defaults }), varySeeds: 1 }),
    /seed mode/,
  )
})

test('atlas seed draws preserve a pinned shape or size and reproduce a selected cloud', () => {
  const state = {
    axes: ['sun', 'exposure'],
    n: 2,
    seed: 50,
    base: { ...defaults, shapeSeed: 0 },
    varySeeds: true,
  }
  const [a, b] = atlas(state).panels[0]
  const first = cloud(a.seed, a.params, 24),
    second = cloud(b.seed, b.params, 24)
  assert.equal(first.form.shapeSeed, 0)
  assert.notEqual(first.form.widthKm, second.form.widthKm)
  const saved = recipe(state)
  assert.deepEqual(cloud(saved.tileSeeds[a.row][a.col], saved.rows[a.row][a.col], 24).sigma, first.sigma)
  const fixed = atlas({ ...state, base: { ...defaults, sizeSeed: 0 } }).panels[0].map((c) =>
    cloud(c.seed, c.params, 24),
  )
  assert.equal(fixed[0].form.widthKm, fixed[1].form.widthKm)
  assert.notDeepEqual(fixed[0].sigma, fixed[1].sigma)
})
