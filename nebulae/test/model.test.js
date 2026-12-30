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
test('fine structure redistributes weight across scales while leaving positions and lighting intact', () => {
  const a = generate({ ...base, id: 'nursery', detail: 0 }),
    b = generate({ ...base, id: 'nursery', detail: 1 })
  let sum = 0,
    diff = 0,
    little = Infinity,
    big = 0,
    total = 0
  for (let i = 0; i < a.rows.length; i += stride) {
    const x = a.rows[i + 9],
      y = b.rows[i + 9]
    sum += x
    diff += Math.abs(x - y)
    total += y
    assert.deepEqual(a.rows.subarray(i, i + 9), b.rows.subarray(i, i + 9))
    if (a.rows[i + 13] === 0) {
      const trace = a.rows[i + 3] + a.rows[i + 6] + a.rows[i + 8]
      little = Math.min(little, trace)
      big = Math.max(big, trace)
    }
  }
  assert(big / little > 100)
  assert(diff > 0.1 * sum)
  assert(Math.abs(sum - total) < 1e-6)
  assert.deepEqual(a.lights, b.lights)
})
test('dark nebula has a separate, repeatable background', () => {
  const a = generate({ ...base, id: 'dark' })
  assert.equal(a.background.rows.length, 880 * stride)
  assert.deepEqual(a.background, generate({ ...base, id: 'dark', spread: 1.6 }).background)
})
