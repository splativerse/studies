import test from 'node:test'
import assert from 'node:assert/strict'
import { stride } from '../../atlas/field.js'
import { size, point, bake } from '../../atlas/bezier.js'
import { compose } from '../../atlas/coupling.js'
import { checkCurves, fieldOptions } from '../../atlas/curve-checks.js'
import { generate, catalog } from '../src/model.js'
const params = { ...fieldOptions, structure: 1, spread: 1 }
test('every diffuse class supports both kernels without moving embedded lights or losing the backdrop', () => {
  for (const id in catalog) {
    const p = { ...params, id }
    const field = generate(p)
    checkCurves(field, p, catalog[id], 'nebulae')
    const mixed = bake(compose(field))
    const emitters = 3 * field.lights.length * stride
    assert.deepEqual(mixed.rows.slice(0, emitters), field.rows.slice(0, emitters))
    assert.equal(mixed.background, field.background)
    if (field.lights.length) {
      const j = emitters
      assert.ok(mixed.rows[j + 14] > 0)
      assert.deepEqual(mixed.rows.slice(j + 14, j + 22), field.rows.slice(j + 14, j + 22))
    }
  }
})
test('disk and belt arcs follow their orbital planes and conserve the parent weight with a knot', () => {
  for (const id of ['disk', 'ring', 'belt']) {
    const p = { ...params, id },
      f = generate(p),
      m = compose(f)
    const n = f.rows.length / stride
    let extra = n
    for (let i = 0; i < n; i++) {
      const c = f.sweeps.subarray(i * size, (i + 1) * size)
      if (!c[0]) continue
      const r = i * stride,
        center = f.rows.subarray(r, r + 3)
      const radius = (pos) => Math.hypot(pos[0] + (id === 'belt' ? 0.09 : 0), pos[2])
      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        const a = point(c, t)
        assert.ok(Math.abs(radius(a) - radius(center)) < 0.001)
        assert.ok(Math.abs(a[1] - center[1]) < 1e-6)
      }
      assert.equal(f.links[i * 4 + 2], 2)
      const k = extra++ * stride
      assert.ok(Math.abs((m.rows[r + 9] + m.rows[k + 9]) / f.rows[r + 9] - 1) < 1e-6)
      const knot = point(c, f.links[4 * i + 3])
      knot.forEach((x, j) => assert.ok(Math.abs(m.rows[k + j] - x) < 1e-6))
    }
    assert.equal(extra, m.rows.length / stride)
    const other = generate({ ...p, bend: 0 })
    assert.deepEqual(other.rows, f.rows)
    assert.notDeepEqual(other.sweeps, f.sweeps)
  }
})
