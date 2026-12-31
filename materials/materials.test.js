import test from 'node:test'
import assert from 'node:assert/strict'
import { bake, defaults, finish, channels } from './bake.js'
import { wavelet } from './wavelet.js'
import { surface, random } from './surface.js'
import { plantSurfaces } from '../plantae/src/surfaces.js'
import { defaults as plant, studies } from '../plantae/src/model.js'
import { rockSurfaces, bedSurfaces } from '../lithos/src/surfaces.js'
import { defaults as rock, worlds } from '../lithos/src/model.js'
import { survey, initial } from '../botanist/src/model.js'
import { collection } from '../botanist/src/surfaces.js'
import { cover, mineralLayers } from '../botanist/src/ground.js'
import { deposit } from '../lithos/src/rock.js'
import { plantBed } from '../plantae/src/surfaces.js'
import { grow } from '../plantae/src/grow.js'
import { groundField, blendGround } from './ground.js'

const recipes = [
  ...plantSurfaces(plant),
  ...plantSurfaces({ ...plant, ...studies['Fan palm'][0] }),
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
  const ice = collection(survey({ ...initial, from: 'EF', position: 0, spread: 0, stones: 0 }))
  assert.equal(ice.length, 1)
  assert.equal(ice[0].label, 'Ice · ground')
})

test('selected deposit, stand and prairie compositions replay and share a periodic spatial mask', () => {
  const p = { ...rock, size: 84 }
  const group = deposit(341, p, 70, 85, 'Basalt', 27)
  const [bed] = bedSurfaces(p, group)
  assert.equal(bed.populations.length, 2)
  assert.equal(
    bed.populations.reduce((s, b) => s + b.count, 0),
    group.children.length,
  )
  assert.equal(bed.tileMeters, 0.336)
  assert.notDeepEqual(bed, bedSurfaces(p)[0])
  const stand = plantBed(
    [0, 1, 2].map((seed) => ({ plant: grow(seed, { ...plant, blade: 30 + 11 * seed }) })),
    { mode: 'Mixed' },
  )
  assert.equal(stand.litter.length, 3)
  const site = survey({ ...initial, habitat: 'Grassland', from: 'BSk', to: 'Cfb', position: 27 })
  const [prairie] = collection(site)
  assert.ok(prairie.mix.some((c) => c.recipe.label === 'Grass thatch'))
  assert.deepEqual(prairie.soils, site.soils)
  assert.ok(!collection(survey(initial))[0].litter.some((p) => p.id === 'mat'))
  for (const recipe of [bed, stand, prairie]) {
    assert.ok(Math.abs(recipe.mix.reduce((s, c) => s + c.weight, 0) - 1) < 1e-9)
    const sample = groundField(recipe, 17)
    const at = (x, y) => {
      const f = new Float32Array(5)
      sample(x, y, f, 0)
      assert.ok(f.every(Number.isFinite))
      return f
    }
    for (const x of [0.01, 0.5, 0.882]) assert.deepEqual(at(x, x), at(x + 1, x - 1))
    const maps = bake(recipe, 9, 64, deformed)
    assert.deepEqual(maps, bake(JSON.parse(JSON.stringify(recipe)), 9, 64, deformed))
    const onlyFirst = { ...recipe, mix: [recipe.mix[0]] }
    assert.notDeepEqual(maps.albedo, bake(onlyFirst, 9, 64, deformed).albedo)
  }
})

test('matching tiles have different interiors and identical edges after drift, normals and AO', () => {
  const [bed] = bedSurfaces(rock)
  const n = 128
  const first = bake(bed, 4294967295, n, deformed)
  const second = bake({ ...bed, edgeSeed: 4294967295 }, 0, n, deformed)
  for (const ch of channels) {
    assert.notDeepEqual(first[ch], second[ch])
    for (let i = 0; i < n; i++)
      for (const p of [i, n * i, n * i + n - 1, n * (n - 1) + i]) {
        assert.deepEqual(first[ch].slice(p * 4, p * 4 + 4), second[ch].slice(p * 4, p * 4 + 4))
      }
  }
})

test('ground manifests can combine across independent studies at matching physical scales', () => {
  const [river] = bedSurfaces({ ...rock, size: 84 })
  const [prairie] = collection(
    survey({ ...initial, habitat: 'Grassland', from: 'BSk', to: 'Cfb', position: 27 }),
  )
  const before = structuredClone(prairie)
  const mix = blendGround(prairie, { tiles: [{ recipe: river }] })
  assert.deepEqual(before, prairie)
  assert.equal(mix.mix.length, river.mix.length + prairie.mix.length)
  assert.equal(mix.mix.at(-1).recipe.repeat, 3)
  assert.equal(mix.tileMeters, 1)
  assert.ok(mix.litter.length > 0)
  const maps = bake(mix, 48, 64)
  assert.deepEqual(maps, bake(JSON.parse(JSON.stringify(mix)), 48, 64))
  assert.notDeepEqual(maps.albedo, bake(prairie, 48, 64).albedo)
  for (const broken of [
    null,
    { tiles: [] },
    { tiles: [{ recipe: { ...river, tileMeters: 1e-8 } }] },
    { tiles: [{ recipe: { ...river, count: 1e8 } }] },
  ])
    assert.throws(() => blendGround(prairie, broken))
})

test('survey and deposit use identical gravel and fines at the same sorting', () => {
  for (const geology of ['River gravel', 'Frost scree', 'Desert pavement', 'Woodland till']) {
    const site = cover(survey({ ...initial, geology }))
    const group = { children: [{ userData: { params: site.params } }], userData: { sorting: site.sorting } }
    const [bed] = bedSurfaces(site.params, group)
    const layers = mineralLayers(site)
    for (const [i, { recipe, weight }] of layers.entries()) {
      assert.deepEqual(recipe, { ...bed.mix[i].recipe, mineral: true })
      assert.ok(Math.abs(weight - bed.mix[i].weight * site.share) < 1e-8)
      assert.deepEqual(bake(recipe, 89, 64, deformed), bake(bed.mix[i].recipe, 89, 64, deformed))
    }
  }
})

test('detached organs follow the plant and each litter arrangement replays through a deformed bake', () => {
  const sources = ['Oak', 'Birch', 'Pine', 'Fan palm', 'Baobab'].map(
    (foliage) => plantSurfaces({ ...plant, foliage })[2],
  )
  assert.deepEqual(
    sources.map((b) => b.litter[0].form),
    ['oak', 'birch', 'needle', 'strip', 'palmate'],
  )
  const bed = sources[0]
  const bare = bake({ ...bed, count: 0 }, 99, 128, deformed)
  const seen = new Set()
  for (const litterStyle of ['scatter', 'pockets', 'drift', 'mat', 'brush']) {
    const r = { ...bed, litterStyle }
    const output = bake(r, 99, 128, deformed)
    assert.deepEqual(output, bake(JSON.parse(JSON.stringify(r)), 99, 128, deformed))
    for (const key of channels) assert.notDeepEqual(output[key], bare[key])
    seen.add(output.height.join())
  }
  assert.equal(seen.size, 5)
  const clear = bake({ ...sources[2], count: 0 }, 8, 128)
  const changed = (litterStyle) =>
    bake({ ...sources[2], litterStyle }, 8, 128).height.reduce((s, x, i) => s + (x > clear.height[i]), 0)
  assert.ok(changed('mat') > changed('scatter'))
})
test('three plate patterns wrap on a shared bed and affect all five material channels', () => {
  const [bed] = bedSurfaces({ ...rock, material: 'Sandstone', world: 'Earth desert', size: 830 })
  const maps = (plates) =>
    bake({ ...bed, mix: bed.mix.map((c) => ({ ...c, recipe: { ...c.recipe, plates } })) }, 17, 128)
  const bare = maps('none')
  const seen = new Set()
  for (const plates of ['flakes', 'slabs', 'ledges']) {
    const out = maps(plates)
    for (const key of channels) assert.notDeepEqual(out[key], bare[key])
    seen.add(out.height.join())
    const field = surface({ ...bed.mix[0].recipe, plates }, 14)
    const sample = (x, y) => {
      const f = new Float32Array(5)
      field(x, y, f, 0)
      return f
    }
    for (let i = 0; i < 64; i++) assert.deepEqual(sample(i / 64, 0.001), sample(i / 64 + 1, -0.999))
  }
  assert.equal(seen.size, 3)
  assert.throws(() =>
    blendGround(bed, {
      tiles: [
        {
          recipe: { ...bed, mix: bed.mix.map((c) => ({ ...c, recipe: { ...c.recipe, plateDensity: 120 } })) },
        },
      ],
    }),
  )
})

test('octaves close across tile edges and contribute to all maps before wavelet processing', async () => {
  const { octaveField, variation } = await import('./octaves.js')
  const config = { ...variation, octaves: 6, lacunarity: 1.8, persistence: 77 }
  const noise = octaveField(934, 256, config)
  for (let i = 0; i < 64; i++) assert.ok(Math.abs(noise(i / 64, 0.137) - noise(i / 64 - 1, 1.137)) < 1e-9)
  const r = recipes[2]
  const maps = bake(r, 934, 128, config)
  for (const k of channels) assert.notDeepEqual(maps[k], bake(r, 934, 128, { ...config, octaves: 1 })[k])
  assert.deepEqual(bake(r, 934, 64, { octaves: 1 }), bake(r, 934, 64, { persistence: 0 }))
  assert.deepEqual(bake(r, 934, 64, { strength: 0 }), bake(r, 934, 64, { ...config, strength: 0 }))
  assert.throws(() => bake(r, 934, 64, { octaves: 12 }))
})
