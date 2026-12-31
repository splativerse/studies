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
  const legacy = { ...patch, terrainId: original.terrainId.replace(/^planet-/, 'mundus-') }
  assert.match(source.terrainId, /^planet-/)
  assert.equal(tileSource(p, legacy).terrainId, source.terrainId)
  assert.throws(() => tileSource({ ...p, landSeed: p.landSeed + 1 }, legacy), /different terrain/)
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

import { parameters, scenario, savedSite, tangentAxes } from '../scripts/diffusion/scenario.js'
import { pages } from '../src/cube.js'

test('a diffusion request keeps the saved planet and separates terrain from weather and remixed detail', () => {
  const params = { ...preset('Active crust'), detailPct: 80, seed: 456 }
  const saved = { tool: 'Mundus', version: 1, params, review: { face: 1, x: 42, z: 55 } }
  const first = scenario(saved, '0')
  assert.deepEqual(first.params, { ...params, detailPct: 0, landSeed: 0 })
  assert.equal(saved.params.detailPct, 80)
  assert.equal(first.tool, 'Planet Lab')
  assert.deepEqual(scenario(first), first)
  assert.throws(() => scenario({ ...saved, tool: 'Other' }), /v1/)
  assert.equal(parameters({ ...first, seed: 0 }).world, 'Active crust')
  assert.throws(() => parameters({ ...first, seed: 1 }), /disagree/)
  assert.throws(() => scenario(saved, '4294967296'), /seed/)
  assert.throws(() => scenario(saved, '-1'), /seed/)
  assert.throws(() => scenario({ ...saved, version: 2 }), /v1/)
  assert.throws(() => savedSite(), /Geologist/)
  assert.throws(() => savedSite({ face: 6, x: 0, z: 0 }), /Geologist/)
  assert.equal(savedSite({ face: 2, x: pages, z: 50, fold: true }).fold, true)
  const legacy = parameters({ seed: 27, geology: 'plates' })
  assert.equal(tileSource(legacy).terrainId, coast.terrainId)
})

test('saved patch axes round-trip body directions on every face and both poles', () => {
  for (let face = 0; face < 6; face++) {
    for (const up of [direction(face, 1, 1, 2), direction(face, 5, 12, 23)]) {
      const axes = tangentAxes(up)
      const v = direction(4, 38, 25, 64)
      const body = up.map((_, i) => axes.reduce((sum, a, k) => sum + a[i] * v[k], 0))
      for (const [i, axis] of axes.entries()) {
        const local = axis.reduce((s, a, k) => s + a * body[k], 0)
        assert.ok(Math.abs(v[i] - local) < 1e-12)
      }
    }
  }
})
