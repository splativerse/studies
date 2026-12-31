import assert from 'node:assert/strict'
import test from 'node:test'
import { drainage, fans, maxShift } from '../scripts/diffusion/drainage.js'

const n = 128
// A valley feeding a shallow coast, with a pond below sea level on land.
function valley(depth) {
  return Float32Array.from({ length: n * n }, (_, i) => {
    const x = i % n,
      y = Math.floor(i / n)
    if (x === 50 && y === 40) return -4
    return y < 84 ? 84 - y + Math.abs(x - 64) * 0.9 : -depth
  })
}

test('inland depressions spill over land, only coastal catchments form shelves', () => {
  const raw = valley(1)
  const routes = drainage(raw, n)
  assert.ok(routes.spillM[40 * n + 50] > 0)
  assert.ok(routes.mouths.length > 0)
  for (const { x, y, km2, dy } of routes.mouths) {
    assert.equal(y, 83)
    assert.ok(dy > 0 && km2 >= 2)
  }
  for (const sign of [1, -1]) {
    const flat = new Float32Array(n * n).fill(sign)
    const sea = drainage(flat, n)
    assert.equal(sea.mouths.length, 0)
    assert.ok(fans(flat, n, sea).weight.every((v) => v === 0))
  }
})

test('shelf growth is repeatable, limited in deep water and keeps outlet routes open', () => {
  const raw = valley(1),
    deep = valley(50)
  const routes = drainage(raw, n)
  const shallow = fans(raw, n, routes, 27)
  const sum = (a) => a.reduce((x, y) => x + y, 0)
  assert.deepEqual(fans(raw, n, drainage(raw, n), 27), shallow)
  assert.ok(sum(shallow.weight) > sum(fans(deep, n, drainage(deep, n), 27).weight))
  assert.ok(shallow.weight.every((w) => w >= 0 && w <= 1))
  for (const { x, y } of routes.mouths) {
    for (let i = routes.receiver[y * n + x]; i >= 0; i = routes.receiver[i]) {
      assert.ok(raw[i] + maxShift * shallow.weight[i] <= 0)
    }
  }
})
