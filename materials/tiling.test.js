import { patchSamples } from './tiling.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'

function sample(x, z, world = true) {
  const taps = patchSamples(x, z, 1, 1729, world)
  return taps.reduce(
    (sum, t) => sum + t.weight * Math.sin(t.u * Math.PI * 2) * Math.cos(t.v * Math.PI * 2),
    0,
  )
}
test('world patches meet across triangle and chunk boundaries, even at negative coordinates', () => {
  for (const x of [-1e5, -20 / 1.35, 0, 1 / 1.35, 100000]) {
    for (const seed of [0, 4294967295]) {
      const a = patchSamples(x, 0, 1, seed)
      assert.ok(a.every((t) => t.weight >= 0))
      assert.ok(Math.abs(a.reduce((v, t) => v + t.weight, 0) - 1) < 1e-10)
      assert.deepEqual(a, patchSamples(2 * x, 0, 2, seed))
    }
    assert.ok(Math.abs(sample(x - 1e-7, 0) - sample(x + 1e-7, 0)) < 0.00001)
    assert.ok(Math.abs(sample(x, -1e-7) - sample(x, 1e-7)) < 0.00001)
  }
})
test('world blending suppresses the one-tile repeating signal across a 1 km transect', () => {
  for (const world of [false, true]) {
    let xy = 0,
      xx = 0,
      yy = 0
    for (let i = 0; i < 8192; i++) {
      const x = i / 8 - 512,
        z = 0.3 * Math.sin(x * 0.1)
      const a = sample(x, z, world),
        b = sample(x + 1, z, world)
      xy += a * b
      xx += a * a
      yy += b * b
    }
    const similarity = xy / Math.sqrt(xx * yy)
    assert.ok(world ? Math.abs(similarity) < 0.15 : similarity > 0.99999)
  }
})
