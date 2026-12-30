import test from 'node:test'
import assert from 'node:assert/strict'
import { bake, defaults, finish, channels } from './bake.js'
import { wavelet } from './wavelet.js'
import { surface, random } from './surface.js'
import { plantSurfaces } from '../plantae/src/surfaces.js'
import { defaults as plant, studies } from '../plantae/src/model.js'
import { rockSurfaces } from '../lithos/src/surfaces.js'
import { defaults as rock, worlds } from '../lithos/src/model.js'
import { survey, initial } from '../botanist/src/model.js'
import { collection } from '../botanist/src/surfaces.js'

const recipes = [
  ...plantSurfaces(plant),
  ...plantSurfaces({ ...plant, ...studies['Columnar cactus'][0] }),
  ...plantSurfaces({ ...plant, ...studies['Prairie grass'][0] }),
  ...rockSurfaces(rock),
]
const deformed = { warp: 66, drift: 48, medium: 77, fine: 116, relief: 81 }
test('all procedural material fields repeat exactly across each tile period', () => {
  for (const recipe of recipes) {
    const sample = surface(recipe, 45)
    for (const [x, y] of [
      [0, 0],
      [0.004, 0.998],
      [0.88, 0.46],
      [-0.3, 0.87],
    ]) {
      const value = (u, v) => {
        const f = new Float32Array(5)
        sample(u, v, f, 0)
        assert.ok(f.every(Number.isFinite))
        return f
      }
      assert.deepEqual(value(x, y), value(x - 1, y))
      assert.deepEqual(value(x, y), value(x, y + 1))
    }
  }
})
function shift(field, n, k) {
  return field.map((_, i) => {
    const p = Math.floor(i / k)
    return field[k * (((Math.floor(p / n) + 13) % n) * n + (((p % n) + 21) % n)) + (i % k)]
  })
}
test('wavelet bands reconstruct at unity and wrap without edge padding', () => {
  const n = 64
  const f = Float32Array.from({ length: 5 * n * n }, random(41))
  assert.ok(wavelet(f.slice(), n, 100, defaults).every((v, i) => Math.abs(v - f[i]) < 2e-7))
  const settings = { ...defaults, fine: 0, medium: 72 }
  const a = wavelet(f.slice(), n, 3, settings),
    b = wavelet(shift(f, n, 5), n, 3, settings)
  assert.deepEqual(shift(a, n, 5), b)
  const m = finish(a, n, 0.04),
    t = finish(b, n, 0.04)
  for (const c of channels) assert.deepEqual(shift(m[c], n, 4), t[c])
})
test('deformed materials replay across JSON and respond to all controls', () => {
  for (const recipe of recipes) {
    const actual = bake(recipe, 4294967295, 64, deformed)
    const replay = bake(JSON.parse(JSON.stringify(recipe)), 4294967295, 64, deformed)
    for (const c of channels) {
      assert.deepEqual(actual[c], replay[c])
      assert.ok(
        actual[c].some((v, i) => i % 4 === 0 && v !== actual[c][0]),
        recipe.label + ' ' + c,
      )
    }
    for (let i = 0; i < actual.normal.length; i += 4) {
      const a = actual.normal
      const len = Math.hypot(a[i] - 127.5, a[i + 1] - 127.5, a[i + 2] - 127.5)
      assert.ok(Math.abs(len - 127.5) < 1)
    }
  }
  const plain = bake(recipes[0], 0, 128)
  for (const k of Object.keys(deformed)) {
    const changed = bake(recipes[0], 0, 128, { [k]: deformed[k] })
    assert.notDeepEqual(changed.normal, plain.normal)
    if (k === 'relief') assert.deepEqual(changed.albedo, plain.albedo)
    else assert.notDeepEqual(changed.albedo, plain.albedo)
  }
  assert.notDeepEqual(plain.albedo, bake(recipes[0], 1, 128).albedo)
  assert.throws(() => bake(recipes[0], 0, 70))
})
test('litter wraps at both edges and preserves the other channels at zero relief', () => {
  const recipe = { ...recipes[2], count: 500 }
  const tile = bake(recipe, 18, 128, { relief: 0 })
  const soil = bake({ ...recipe, count: 0 }, 18, 128)
  assert.ok(tile.ao.every((v) => v === 255))
  assert.ok(tile.normal.every((v, i) => v === (i % 4 < 2 ? 128 : 255)))
  for (const step of [1, 128]) {
    const pairs = Array.from({ length: 128 }, (_, i) => 4 * i * step)
    const offset = 4 * 127 * (step === 1 ? 128 : 1)
    assert.ok(
      pairs.some(
        (i) => tile.height[i] !== soil.height[i] && tile.height[i + offset] !== soil.height[i + offset],
      ),
    )
  }
})
test('site and material choices drive the collection and geological surfaces', () => {
  for (const world in worlds) {
    const p = { ...rock, world }
    const [a] = rockSurfaces({ ...p, exposure: 0 })
    const [b] = rockSurfaces({ ...p, exposure: 100 })
    assert.notDeepEqual(a, b)
    assert.ok(bake(b, 7, 64).height.some((v) => v > 0 && v < 255))
  }
  const s = survey(initial)
  const [mixed, soil, top] = collection(s)
  assert.equal(top.seed, s.plants[0].seed)
  assert.equal(mixed.base, soil.base)
  assert.ok(Math.abs(mixed.litter.reduce((a, b) => a + b.weight, 0) - 1) < 1e-8)
  assert.ok(mixed.count > 0)
  const ice = collection(survey({ ...initial, from: 'EF', position: 0, spread: 0 }))
  assert.equal(ice.length, 1)
  assert.equal(ice[0].label, 'Ice · ground')
})
