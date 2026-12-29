import test from 'node:test'
import assert from 'node:assert/strict'
import { validate, defaults, studies, world, express, spectra } from '../src/model.js'
import { grow } from '../src/grow.js'
import { meshPlant, dispose } from '../src/mesh.js'
import { layout, arrayJSON, restore } from '../src/array.js'
import { stand } from '../src/stand.js'
import { litter } from '../src/litter.js'

const params = (name) => ({ ...defaults, ...studies[name][0] })
const basic = params('Meadow blooms')
test('replay including seed zero and full unsigned range', () => {
  for (const seed of [0, 1729, 4294967295]) {
    assert.deepEqual(grow(seed, basic), grow(seed, structuredClone(basic)))
  }
  assert.notDeepEqual(grow(12, basic).axes, grow(13, basic).axes)
  for (const bad of [-1, 4294967296, NaN, 2.1]) assert.throws(() => validate(bad, basic))
  assert.throws(() => grow(1, { ...basic, soil: 'Bogus' }))
})
test('array coordinates are unique, replayable and match the JSON rows', () => {
  for (const [dims, n] of [
    [2, 8],
    [3, 3],
    [3, 4],
    [3, 5],
    [6, 2],
    [6, 3],
    [8, 2],
  ]) {
    const axes = (dims <= 3 ? ['habit', 'forks', 'wetness'] : Object.keys(world)).slice(0, dims)
    const state = { seed: 0, n, axes, base: defaults }
    const data = arrayJSON(state)
    const { cells } = layout(restore(JSON.parse(JSON.stringify(data))))
    assert.equal(cells.length, n ** dims)
    assert.equal(new Set(cells.map((c) => JSON.stringify(c.params))).size, cells.length)
    for (const { col, row, params } of cells) assert.deepEqual(data.rows[row][col], params)
  }
  assert.throws(() => layout({ seed: 1, base: defaults, axes: ['blade', 'blade', 'forks'], n: 4 }))
})
test('all presets have connected shoots and finite mesh coordinates', () => {
  for (const k of Object.keys(studies)) {
    const plant = grow(1729, params(k))
    for (const a of plant.axes) {
      if (a.parent !== -1) assert.equal(a.pts[0], plant.axes[a.parent].pts[a.node])
      assert.ok(a.radii.every((r) => r > 0))
    }
    for (const a of [...plant.leaves, ...plant.organs])
      assert.equal(a.origin, plant.axes[a.parent].pts[a.node])
    const model = meshPlant(plant)
    assert.ok(model.children.length)
    for (const { geometry: g } of model.children) {
      for (const a of Object.values(g.attributes)) assert.ok(a.array.every(Number.isFinite), k)
      assert.ok(
        g.index.array.every((i) => i < g.attributes.position.count),
        k,
      )
      assert.equal(g.index.count % 3, 0)
    }
    dispose(model)
  }
})
test('reproductive display preserves the same skeleton and bud sites', () => {
  const flower = grow(53, basic)
  for (const reproduction of ['Berries', 'Nuts']) {
    const fruit = grow(53, { ...basic, reproduction })
    assert.deepEqual(flower.axes, fruit.axes)
    assert.deepEqual(
      flower.organs.map((a) => a.origin),
      fruit.organs.map((a) => a.origin),
    )
  }
  assert.ok(grow(2, params('Twining vine')).organs.length > 1)
  assert.ok(grow(2, params('Rhizome colony')).axes[0].pts.every((pt) => pt.y < 0))
})
test('air partial pressures and photon overlap affect growth, atmospheric gases fade with immersion', () => {
  for (const f of Object.values(spectra)) assert.ok(Math.abs(1 - f.reduce((a, b) => a + b)) < 1e-9)
  const base = express(defaults)
  assert.ok(Math.abs(base.pCO2 - 42.42) < 1e-8)
  for (const [key, value] of Object.entries({
    co2: 150,
    oxygen: 35,
    light: 50,
    pressure: 70,
    spectrum: 'Green-rich',
    temp: -4,
    soil: 'Sand',
    wetness: 15,
  })) {
    assert.notEqual(base.energy, express({ ...defaults, [key]: value }).energy)
  }
  const kelp = params('Kelp bed')
  assert.equal(express(kelp).energy, express({ ...kelp, pressure: 160, oxygen: 33, co2: 1500 }).energy)
})
test('stand interactions can help or hinder the same focal lineage', () => {
  const dry = params('Desert rosette')
  assert.ok(stand(1729, dry).delta > 0)
  assert.ok(stand(1729, dry, 'Stand', false).delta < 0)
  const patch = stand(1729, defaults, 'Mixed')
  assert.ok(patch.cover >= 0 && patch.cover <= 1)
  assert.ok(patch.delta < 0)
  assert.equal(patch.members.length, 9)
  assert.deepEqual(patch.members[0].params, defaults)
})
test('detritus budget closes and resistant wood can coexist with blade decay', () => {
  const m = grow(2, defaults)
  for (const decay of [false, true]) {
    const { pools } = litter(m, 100, decay, 0)
    for (const { surface, buried, decayed, input } of pools)
      assert.ok(Math.abs(surface + buried + decayed - 100 * input) < 1e-8)
    assert.equal(pools[0].decayed > 0, decay)
    assert.equal(pools[2].decayed, 0)
    assert.ok(pools[2].buried > 0)
  }
})

test('orbital geometry handles the equator, poles, opposite hemispheres and zero tilt', () => {
  const day = (latitude, orbit, tilt = 23.44) =>
    express({ ...defaults, latitude, orbit, tilt }).season.daylight
  assert.ok(Math.abs(day(52, 90) - 16.49) < 0.01)
  assert.ok(Math.abs(day(52, 90) - day(-52, 270)) < 1e-8)
  assert.equal(day(90, 90), 24)
  assert.equal(day(90, 270), 0)
  assert.equal(day(-90, 180), 12)
  for (const orbit of [0, 90, 180, 270]) {
    assert.equal(day(85, orbit, 0), 12)
    assert.equal(day(0, orbit), 12)
  }
  const { cells } = layout({ seed: 0, n: 4, axes: ['orbit', 'tilt'], base: defaults })
  assert.deepEqual(
    cells.slice(0, 4).map((c) => c.params.orbit),
    [0, 90, 180, 270],
  )
})

test('dormancy preserves the skeleton, and evergreens can rest with foliage', () => {
  const p = params('Seasons & tilt')
  const summer = grow(1729, p)
  const winter = grow(1729, { ...p, orbit: 270 })
  const evergreen = grow(1729, { ...p, orbit: 270, deciduous: 0 })
  assert.deepEqual(winter.axes, summer.axes)
  assert.equal(winter.condition.state, 'Dormant')
  assert.equal(winter.leaves.length, 0)
  assert.ok(summer.leaves.length > 0)
  assert.equal(evergreen.leaves.length, summer.leaves.length)
  assert.equal(evergreen.env.energy, 0)
  assert.equal(
    evergreen.axes.some((a) => a.dead),
    false,
  )
  assert.ok(stand(1729, p).cover > stand(1729, { ...p, orbit: 270 }).cover)
})

test('retention affects dead branches alone, never orphans children or reissues debris', () => {
  const p = { ...params('Dieback & retention'), reproduction: 'Flowers' }
  const held = grow(1729, p)
  const pruned = grow(1729, { ...p, retention: 0 })
  assert.ok(held.condition.attached > 0 && held.leaves.length > 0)
  assert.equal(held.condition.attached, pruned.condition.dropped)
  assert.equal(held.leaves.length, pruned.leaves.length)
  const partial = grow(1729, { ...p, retention: 55 })
  for (const axis of partial.axes)
    if (axis.parent >= 0) {
      const parent = partial.axes[axis.parent]
      assert.equal(parent.pts[axis.node], axis.pts[0])
      if (parent.dead) assert.ok(axis.dead)
    }
  for (const organ of [...partial.leaves, ...partial.organs]) {
    assert.equal(partial.axes[organ.parent].dead, false)
    assert.equal(partial.axes[organ.parent].pts[organ.node], organ.origin)
  }
  const snag = grow(1729, { ...p, dieback: 100 })
  assert.equal(snag.condition.state, 'Standing dead')
  assert.equal(snag.axes.length, held.axes.length)
  assert.equal(snag.env.energy, 0)
  assert.equal(snag.leaves.length + snag.organs.length, 0)
  assert.ok(snag.axes.every((a) => a.dead))
  const mesh = meshPlant(snag)
  assert.ok(mesh.getObjectByName('Standing dead wood'))
  dispose(mesh)
  assert.equal(litter(snag, 100).pools[1].initial, 0)
  const bare = grow(1729, { ...p, dieback: 100, retention: 0 })
  assert.ok(bare.axes.every((a) => !a.order))
  const pools = litter(bare, 100).pools
  assert.ok(pools[1].initial > 0)
  for (const r of pools) {
    assert.equal(r.input, 0)
    assert.ok(Math.abs(r.initial - r.surface - r.buried - r.decayed) < 1e-8)
  }
})
test('legacy recipes receive the default season and a living crown', () => {
  const { tilt, latitude, orbit, deciduous, dieback, retention, ...parameters } = defaults
  assert.deepEqual(restore({ version: 1, seed: 0, parameters }).base, defaults)
})
