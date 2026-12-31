import { cubePatch } from '../scripts/diffusion/cube-patch.js'
import { direction } from '../src/cube.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { preset } from '../src/model.js'
import { sites, windowFor, review } from '../src/review.js'
import { tileSource } from '../src/tiles.js'
import { terrainPatch } from '../scripts/diffusion/patch.js'

test('cached relief preserves coast, page boundaries and inherited samples without a model dependency', () => {
  const p = preset('Snow line')
  const original = tileSource(p)
  const view = windowFor(sites.coast, 6)
  const pixels = (original.radiusM * Math.PI) / 180
  const x = Math.round(((view.left + 4) / view.n) * pixels - pixels / 2) - 512
  const y = Math.round(((view.top + 3) / view.n) * pixels - pixels / 2) - 512
  // Strong synthetic stripes challenge both the shoreline and interpolation.
  const raw = Float32Array.from({ length: 1024 ** 2 }, (_, i) => 1000 * Math.sin((i % 1024) * 0.06))
  const patch = terrainPatch({ terrainId: original.terrainId, x, y, pixels }, raw, 'fixture')
  const source = tileSource(p, patch)
  assert.notEqual(source.terrainId, original.terrainId)
  assert.throws(() => tileSource({ ...p, landSeed: p.landSeed + 1 }, patch))
  const result = review(source, view)
  const before = review(original, view)
  assert.equal(result.edgeError, 0)
  assert.equal(result.parentError, 0)
  assert.ok(result.wet > 0 && result.wet < 1)
  assert.ok(result.fine.data.some((v, i) => v !== before.fine.data[i]))
  assert.ok(result.fine.data.every((v, i) => (before.fine.data[i] > 0 ? v > 0 : v === before.fine.data[i])))
  const far = windowFor(sites.ridge, 6).position(0.5, 0.5)
  assert.equal(source.ground(far), original.ground(far))
  assert.equal(patch.signed.elevation(far, 42), 42)
  assert.equal(patch.signed.elevation([0, 0, -1], 42), 42)
  const signed = review(tileSource(p, patch.signed), view)
  assert.ok(signed.wet !== result.wet)
  assert.equal(signed.edgeError, 0)
  assert.equal(signed.parentError, 0)
})

test('six deliberately conflicting chart predictions blend across every edge and corner', () => {
  const params = preset('Snow line')
  const field = new Float32Array(6 * 2 * 128 * 128)
  for (let face = 0; face < 6; face++) field.fill((face + 1) * 100, face * 32768, (face + 1) * 32768)
  const patch = cubePatch({ terrainId: 'test', seed: 42 }, field, 'test', params.radiusKm * 1000)
  const samples = new Map()
  for (let f = 0; f < 6; f++)
    for (const i of [0, 1, 2])
      for (const j of [0, 1, 2]) {
        if (i === 1 && j === 1) continue
        const up = direction(f, i, j, 2)
        const sample = samples.get(up.join(',')) ?? { up, faces: [] }
        sample.faces.push(f)
        samples.set(up.join(','), sample)
      }
  assert.equal(samples.size, 20)
  for (const { up, faces } of samples.values()) {
    const expected = faces.reduce((s, f) => s + (f + 1) * 100, 0) / faces.length
    assert.ok(Math.abs(patch.guide(up).height - expected) < 1e-8)
    for (const f of faces) {
      const shifted = up.map((v, i) => v + direction(f, 1, 1, 2)[i] * 1e-8)
      assert.ok(Math.abs(patch.guide(shifted).height - expected) < 0.001)
    }
  }
})

import { coast, region } from '../src/region.js'
test('offline plate coast has stable heights and the drainage adjustment fades with the shelf control', () => {
  const p = { ...preset('Snow line'), geology: 'plates' }
  const raw = region('raw'),
    mix = region('blend', 20),
    full = region('blend', 100)
  assert.equal(tileSource(p).terrainId, raw.terrainId)
  assert.throws(() => tileSource({ ...p, landSeed: 28 }, mix))
  const view = windowFor(coast.target, 6)
  let changed = 0
  for (let i = 0; i < 100; i++)
    for (let j = 0; j < 100; j++) {
      const up = view.position(i / 100, j / 100)
      const a = raw.elevation(up, 0),
        b = mix.elevation(up, 0),
        c = full.elevation(up, 0)
      assert.ok(Math.abs(b - a - 0.2 * (c - a)) < 1e-9)
      if (Math.abs(b - a) > 0.001) changed++
    }
  assert.ok(changed > 0)
  const result = review(tileSource(p, mix), view)
  assert.equal(result.edgeError, 0)
  assert.equal(result.parentError, 0)
})
