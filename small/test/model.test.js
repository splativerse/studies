import test from 'node:test'
import assert from 'node:assert/strict'
import { stride, tau } from '../../atlas/field.js'
import { examples, orbit, stock, periodHours, profile, ringField } from '../src/model.js'
import { project } from '../src/rings.js'
const p = examples['Ice bands']
const near = (v, expected, tolerance = 1e-6) =>
  assert.ok(Math.abs(v - expected) < tolerance, v + ' vs ' + expected)
test('solar orbit separates heating, source material and open or bound motion', () => {
  const distant = examples['Oort cloud']
  near(orbit(distant).distance, 19999)
  assert.equal(orbit(distant).activity, 0)
  const close = orbit({ ...distant, position: 0 })
  near(close.distance, 1)
  assert.ok(close.activity > 0)
  assert.equal(orbit(examples.Visitor).path, 'Hyperbolic')
  assert.equal(orbit(examples.Visitor).activity, 0)
  for (const e of [0, 0.7, 1, 1.2, 2]) {
    const a = orbit({ ...distant, e })
    assert.ok(Number.isFinite(a.distance) && a.distance >= 1)
    near(a.distance, orbit({ ...distant, e, position: -100 }).distance)
  }
})
test('secular supply and loss do not depend on orbital phase', () => {
  near(stock({ ...p, age: 0 }).stock, 1)
  near(stock({ ...p, age: p.life }).stock, Math.exp(-1))
  near(stock({ ...p, feed: 1 / p.life, hours: 25 }).stock, 1)
  near(stock({ ...p, feed: 0.1, age: 500, life: 2 }).stock, 0.2)
  assert.ok(periodHours(p.inner, p.density) < periodHours(p.inner + p.width, p.density))
})
test('stable sectors orbit differentially, retain weight and seek exactly', () => {
  const a = profile(p, 1729),
    b = profile({ ...p, hours: 8 }, 1729)
  assert.notDeepEqual(a, profile(p, 983))
  assert.deepEqual(a, profile(p, 1729))
  assert.ok(b[0].phase - a[0].phase > b.at(-1).phase - a.at(-1).phase)
  const x = ringField(p, a),
    y = ringField(p, b)
  for (let i = 0; i < x.length; i += stride) {
    near(Math.hypot(x[i], x[i + 2]), Math.hypot(y[i], y[i + 2]))
    assert.equal(x[i + 9], y[i + 9])
    assert.ok(x[i + 3] * x[i + 8] > x[i + 5] ** 2)
  }
})
test('annular area integral survives sampling budget, phase and projection', () => {
  for (const [state, seed] of [
    [p, 1729],
    [examples['Dust veil'], 91],
    [{ ...examples['Broken arcs'], hours: 17 }, 54],
  ]) {
    const bands = profile(state, seed),
      integral = bands.reduce((v, b) => v + tau * b.r * b.dr * b.depth, 0)
    for (const sectors of [80, 144]) {
      const rows = ringField(state, bands, sectors)
      let sum = 0
      for (let i = 9; i < rows.length; i += stride) sum += rows[i]
      near(sum, integral)
      for (const angle of [1, 21, 90]) {
        const a = (Math.PI * angle) / 180
        const { depth } = project(rows, 512, 512, 76, Math.sin(a), Math.cos(a), false)
        near(depth.reduce((a, b) => a + b, 0) / 76 ** 2 / integral, 1, 0.002)
      }
    }
  }
})
test('main gap stays clear in the face-on projection', () => {
  const rows = ringField(p, profile(p, 1729))
  const { depth } = project(rows, 1024, 1024, 200, 1, 0, false)
  const sample = (u) => depth[512 * 1024 + 512 + Math.round((p.inner + p.width * u) * 200)]
  assert.ok(sample(0.67) < 0.005)
  assert.ok(sample(0.56) > 0.3)
})
