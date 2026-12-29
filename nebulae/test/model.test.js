import test from 'node:test'
import assert from 'node:assert/strict'
import { base, check } from '../../atlas/checks.js'
import { stride, illuminate } from '../../atlas/field.js'
import { catalog, generate } from '../src/model.js'
check('nebulae', catalog, generate)
test('nursery illumination adds linearly, dims behind knots and leaves the field unchanged', () => {
  const q = generate({ ...base, id: 'nursery' })
  const before = q.rows.slice()
  assert.equal(q.lights.length, 4)
  const j = 12 * stride
  const off = illuminate(q, j, { ...base, power: 0 })[0]
  const sum = illuminate(q, j, base)[0]
  const parts = [1, 2, 3, 4].map((solo) => illuminate(q, j, { ...base, solo })[0] - off)
  assert(Math.abs(sum - off - parts.reduce((a, b) => a + b)) < 1e-6)
  assert(sum > off && sum < illuminate(q, j, { ...base, opacity: 0 })[0])
  assert.deepEqual(before, q.rows)
})
