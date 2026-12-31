import test from 'node:test'
import assert from 'node:assert/strict'
import { defaults, studies } from '../src/model.js'
import { grow } from '../src/grow.js'
import { layout, restore, arrayJSON } from '../src/array.js'
import { litter } from '../src/litter.js'
import { meshDrops, meshPlant, dispose } from '../src/mesh.js'

const tree = { ...defaults, ...studies['Plant lifecycles'][0], deciduous: 0 }
const sample = (age, opts = {}) => grow(1729, { ...tree, age, ...opts })
const renewal = { ...defaults, ...studies['Spring renewal'][0] }
const spring = (changes = {}) => grow(42, { ...renewal, ...changes })
function checkTopology(plant) {
  for (const axes of [plant.axes, plant.shed.axes]) {
    for (const [i, a] of axes.entries()) {
      assert.ok(a.parent < i)
      if (a.parent >= 0) assert.equal(a.pts[0], axes[a.parent].pts[a.node])
      assert.ok(a.pts.every((v) => Number.isFinite(v.x + v.y + v.z)))
      assert.ok(a.radii.every((r) => r > 0))
    }
  }
  for (const item of [...plant.leaves, ...plant.organs]) {
    assert.equal(item.origin, plant.axes[item.parent].pts[item.node])
    assert.equal(plant.axes[item.parent].dead, false)
  }
}

test('seasonal leaves and flowers return on the same mature shoots', () => {
  const full = spring()
  const winter = spring({ orbit: 270 })
  const thaw = spring({ orbit: 0 })
  assert.equal(winter.leaves.length + winter.organs.length, 0)
  assert.equal(winter.shed.leaves.length, full.leaves.length)
  assert.ok(thaw.condition.leafArea > 0 && thaw.condition.leafArea < full.condition.leafArea)
  assert.ok(thaw.organs.length && thaw.organs[0].size < full.organs[0].size)
  for (const plant of [winter, thaw, spring({ orbit: 180 })]) {
    checkTopology(plant)
    assert.deepEqual(plant.axes, full.axes)
    assert.equal(plant.leaves.length + plant.shed.leaves.length + plant.condition.pending, full.leaves.length)
  }
  assert.deepEqual(spring(), full)
  const south = spring({ latitude: -52, orbit: 270 })
  assert.equal(south.condition.leafArea, full.condition.leafArea)
  assert.deepEqual(south.organs, full.organs)
})

test('leaf flush and petal opening vary independently without manufacturing litter', () => {
  const full = spring()
  const bare = spring({ regrowth: 0 })
  assert.deepEqual(bare.organs, full.organs)
  assert.equal(bare.condition.pending, full.leaves.length)
  assert.equal(bare.leaves.length + bare.shed.leaves.length, 0)
  assert.equal(litter(bare, 1).pools[0].initial, 0)
  const closed = spring({ bloom: 0 })
  assert.deepEqual(closed.leaves, full.leaves)
  assert.equal(closed.organs.length, 0)
  const partial = spring({ regrowth: 35, bloom: 25 })
  assert.ok(partial.leaves.length > 0 && partial.leaves.length < full.leaves.length)
  assert.ok(partial.condition.leafArea < partial.leaves.length)
  assert.deepEqual(partial.axes, full.axes)
  assert.equal(partial.organs[0].size, full.organs[0].size / 2)
  assert.equal(partial.organs[0].open, 0.25)
  checkTopology(partial)
  assert.equal(spring({ age: 10 }).organs.length, 0)
  const dead = spring({ dieback: 100 })
  assert.equal(dead.leaves.length + dead.condition.pending + dead.organs.length, 0)
  assert.deepEqual(spring({ deciduous: 0, regrowth: 0 }).leaves, spring({ deciduous: 0 }).leaves)
  assert.deepEqual(spring({ reproduction: 'Nuts', bloom: 0 }).organs, spring({ reproduction: 'Nuts' }).organs)
  const { regrowth, bloom, ...legacy } = renewal
  assert.deepEqual(restore({ version: 1, seed: 42, parameters: legacy }).base, renewal)
  assert.deepEqual(grow(42, legacy), full)
  assert.throws(() => spring({ bloom: 101 }))
  assert.throws(() => spring({ regrowth: -1 }))
})

test('age is random-access, preserves old recipes at maturity and sweeps independently', () => {
  const { age, lifecycle, fate, ...old } = tree
  const legacy = restore({ version: 1, seed: 1729, parameters: old })
  assert.deepEqual(legacy.base, tree)
  assert.deepEqual(grow(1729, old), sample(50))
  const scenario = { ...legacy, axes: ['age', 'retention'], n: 3 }
  const replay = restore(JSON.parse(JSON.stringify(arrayJSON(scenario))))
  assert.deepEqual(
    layout(replay)
      .cells.slice(0, 3)
      .map((c) => c.params.age),
    [0, 50, 100],
  )
  for (const bad of [-1, NaN, 101]) assert.throws(() => sample(bad))
  assert.throws(() => sample(35, { fate: 'unknown' }))
  const first = sample(73.5)
  sample(15)
  assert.deepEqual(sample(73.5), first)
})

test('sprout, mature and continued growth have different architecture and reproductive timing', () => {
  const early = sample(0, { reproduction: 'Flowers' })
  const adult = sample(50, { reproduction: 'Flowers' })
  assert.equal(early.leaves.length, 2)
  assert.equal(early.organs.length, 0)
  assert.ok(adult.organs.length > 0)
  assert.ok(early.axes.length < adult.axes.length)
  assert.ok(early.axes[0].pts.at(-1).y < adult.axes[0].pts.at(-1).y * 0.1)
  const old = sample(100, { lifecycle: 'Continued growth' })
  assert.ok(old.axes[0].pts.at(-1).y > adult.axes[0].pts.at(-1).y)
  assert.ok(old.axes[0].radii[0] > adult.axes[0].radii[0])
  assert.ok(old.leaves.length > 0 && !old.life.fallen)
})

test('senescence conserves organs and woody material, including connected downed pieces', () => {
  const adult = sample(50)
  const volume = (p) =>
    litter(p, 0)
      .pools.slice(1)
      .reduce((v, pool) => v + pool.initial, 0)
  const trunk = sample(100, { fate: 'Fallen trunk' })
  const crown = sample(100, { fate: 'Fallen crown' })
  const standing = sample(100, { fate: 'Standing snag' })
  assert.ok(trunk.axes.every((a) => !a.order))
  assert.ok(trunk.life.branches > 0 && trunk.life.sticks > 0)
  assert.equal(crown.axes.length, adult.axes.length)
  assert.equal(crown.shed.axes.length, 0)
  assert.ok(Math.abs(volume(crown) - volume(trunk)) < 1e-8)
  assert.ok(volume(crown) > 0)
  assert.ok(!standing.life.fallen && standing.axes.every((a) => a.dead))
  assert.ok(crown.axes[0].pts.at(-1).y < standing.axes[0].pts.at(-1).y * 0.25)
  for (const p of [trunk, crown, standing, sample(76)]) {
    checkTopology(p)
    assert.equal(p.axes.length + p.shed.axes.length, adult.axes.length)
    assert.equal(p.leaves.length + p.shed.leaves.length, adult.leaves.length)
    assert.equal(p.life.sticks + p.life.branches, p.shed.axes.filter((a) => a.parent < 0).length)
  }
  for (const mesh of [meshPlant(crown), meshDrops(trunk, true)]) {
    for (const m of mesh.children) assert.ok(m.geometry.attributes.position.array.every(Number.isFinite))
    dispose(mesh)
  }
})

test('durability biases natural fate across seeds, forced windfalls vary and replay', () => {
  const natural = new Set(),
    down = new Set()
  for (let seed = 0; seed < 55; seed++) {
    const base = { ...tree, forks: 35, age: 100 }
    const soft = grow(seed, { ...base, support: 0 })
    assert.equal(soft.life.fate, 'Collapsed')
    natural.add(grow(seed, { ...base, support: 100 }).life.fate)
    down.add(grow(seed, { ...base, fate: 'Seeded windfall' }).life.fate)
  }
  assert.ok(natural.has('Standing snag') && natural.has('Partial crown'))
  assert.deepEqual(down, new Set(['Fallen trunk', 'Fallen crown', 'Partial crown']))
})

test('all growth forms keep connected finite geometry at young and late ages', () => {
  for (const [params] of Object.values(studies))
    for (const age of [0, 14, 31, 74, 99, 100]) checkTopology(grow(307, { ...defaults, ...params, age }))
})
