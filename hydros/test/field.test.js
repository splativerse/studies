import { test } from 'node:test'
import assert from 'node:assert/strict'
import { presets, preset, derive, omega, atlas, check, fields, value } from '../src/model.js'
import { field } from '../src/field.js'
const p = preset('Ocean swell')
test('gravity, finite depth, capillarity and viscous scales', () => {
  const d = derive(p)
  assert.ok(Math.abs(d.crossover - 0.01693) < 0.0001)
  assert.ok(Math.abs(omega(p, 0.0001) / 0.0001 - Math.sqrt(p.gravity * p.depth)) < 0.00001)
  assert.ok(omega({ ...p, tension: 500 }, 500) > omega(p, 500))
  assert.equal(derive({ ...p, mu: p.mu * 2 }).damping, 2 * d.damping)
  assert.ok(derive(preset('Titan lake')).period > d.period)
})
test('seed and time replay exactly even after another frame', () => {
  const a = field(p, 1729, 48)
  const heights = a.frame(2).h.slice()
  assert.notDeepEqual(heights, a.frame(1).h)
  assert.deepEqual(heights, a.frame(2).h)
  assert.deepEqual(heights, field(p, 1729, 48).frame(2).h)
  assert.notDeepEqual(heights, field(p, 7, 48).frame(2).h)
})
test('all presets emit finite, bounded surfaces with relief', () => {
  for (const key in presets) {
    const q = preset(key)
    const { min, max, h, bed } = field(q, 1729, 64).frame(1)
    assert.ok(max > min, key)
    assert.ok(
      h.every((y, i) => Number.isFinite(y) && y > -bed[i]),
      key,
    )
  }
})
test('changing the shelf modifies shoaling and zero forcing leaves a plane', () => {
  const q = preset('Shallow shelf')
  assert.notDeepEqual(field(q, 0, 32).frame(2).h, field({ ...q, shelf: 0 }, 0, 32).frame(2).h)
  for (let form = 0; form < 6; form++)
    assert.ok(
      field({ ...q, force: 0, form }, 0, 32)
        .frame(2)
        .h.every((x) => x === 0),
    )
})
test('unrolled cube applies liquid defaults before explicitly swept variables', () => {
  const s = { seed: 7, time: 3, base: p, axis: ['fluid', 'rho', 'gravity'], n: 3 }
  const arr = atlas(s)
  assert.equal(arr.length, 3)
  assert.equal(arr[2][0][2].fluid, 'basalt')
  assert.equal(arr[2][0][2].rho, 300)
  assert.equal(arr[2][0][2].gravity, 32)
  assert.equal(arr[2][0][2].mu, 120)
  assert.throws(() => atlas({ ...s, axis: ['rho', 'rho'] }))
  assert.throws(() => check({ ...p, mu: 0 }, 7))
  for (const f of [0, 1])
    check({ ...p, ...Object.fromEntries(Object.keys(fields).map((k) => [k, value(k, f)])) }, 7)
})
