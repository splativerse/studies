import test from 'node:test'
import assert from 'node:assert/strict'
import {
  blank,
  fromItem,
  massClass,
  specimen,
  taxonomy,
  temperature,
  validateWorld,
} from '../src/classification.js'
import { defaults, experiments, grid } from '../src/model.js'
import { collision, preset } from '../src/impact.js'
import { layers } from '../src/interior.js'
import { worldSampler } from '../src/world.js'

const type = (changes) => taxonomy(validateWorld({ ...blank, ...changes }))
test('thermal and family-specific mass names change exactly at inclusive lower edges', () => {
  const bands = ['Frigid', 'Cold', 'Cool', 'Temperate', 'Warm', 'Hot', 'Torrid']
  ;[0, 90, 170, 250, 330, 500, 1000].forEach((x, i) => {
    assert.equal(temperature(x), bands[i])
    if (i) assert.equal(temperature(x - 1e-6), bands[i - 1])
  })
  for (const [key, edges, names] of [
    ['Earth', [0, 0.002, 0.02, 0.2, 2, 10], ['Micro', 'Mini', 'Sub', '', 'Super', 'Mega']],
    ['Neptune', [0, 4, 10, 25, 62.5], ['Mini', 'Sub', '', 'Super', 'Mega']],
    ['Jupiter', [0, 63.6, 636, 3180], ['Sub', '', 'Super', 'Mega']],
  ]) {
    edges.forEach((mass, i) => {
      assert.equal(massClass(mass, key).prefix, names[i])
      if (i) assert.equal(massClass(mass - 1e-6, key).prefix, names[i - 1])
    })
  }
})
test('pressure, area and explicit floor phase distinguish exposed surfaces', () => {
  const check = (params, word) => assert.equal(type(params).surface, word)
  check({ pressure: null }, 'Unknown')
  check({ pressure: 1e-10 }, 'Airless')
  check({ pressure: 1e-9, coverage: 0 }, 'Dry')
  check({ coverage: 0.001, liquid: 'Hydrocarbons' }, 'Lakes')
  check({ coverage: 10 }, 'Seas')
  check({ coverage: 99.99 }, 'Seas')
  const deep = { coverage: 100, depth: 200 }
  check(deep, 'Global ocean')
  for (const floor of ['VI', 'VII']) check({ ...deep, floor }, 'Ice-floored ocean')
  check({ ...deep, depth: 199, floor: 'VII' }, 'Global ocean')
  check({ ...deep, liquid: 'Ammonia', floor: 'VI' }, 'Global ocean')
  check({ ...deep, gas: 1 }, 'No exposed surface')
})
test('bulk thresholds are strict, preserve mixed labels and respond to water phase', () => {
  for (const [k, edge, word] of [
    ['metal', 50, 'Metal-rich'],
    ['water', 25, 'Water-rich'],
    ['carbon', 25, 'Carbon-rich'],
    ['gas', 25, 'H/He-rich'],
  ]) {
    assert.notEqual(type({ [k]: edge }).composition, word)
    assert.equal(type({ [k]: edge + 0.001 }).composition, word)
  }
  const mixed = type({ metal: 51, carbon: 32 })
  assert.equal(mixed.composition, 'Metal-rich')
  assert.deepEqual(mixed.overlap, ['Carbon-rich'])
  const rich = { mass: 3, water: 55 }
  assert.equal(type(rich).mass.name, 'Super-Earth')
  for (const phase of ['Supercritical', 'Vapor'])
    assert.equal(type({ ...rich, phase }).mass.name, 'Mini-Neptune')
  assert.equal(type({ gas: 25 }).mass.family, 'Neptune')
  assert.equal(type({ other: 30 }).mass.family, 'Neptune')
  assert.equal(type({ mass: 1e-6 }).mass, null)
  assert.equal(type({ mass: 1e-6, shape: 'Round' }).mass.name, 'Micro-Earth')
  assert.equal(type({ mass: 0.001, shape: 'Irregular' }).mass, null)
})
test('invalid recipes are rejected and layer masses close for all materials', () => {
  for (const changes of [
    { mass: 0 },
    { mass: NaN },
    { gas: 100 },
    { floor: 'V' },
    { phase: 'unknown' },
    { temp: -1 },
    { coverage: 101 },
    { pressure: Infinity },
    { other: -1 },
  ]) {
    assert.throws(() => specimen({ ...blank, ...changes }))
  }
  for (const q of [
    { carbon: 40, other: 5, water: 20, gas: 3 },
    { phase: 'Vapor', water: 45 },
    { metal: 0, water: 0, gas: 100 },
    { mass: 0.000001 },
    { mass: 0.000001, shape: 'Round' },
  ]) {
    const item = specimen({ ...blank, ...q })
    const rows = layers(item, 0)
    assert.equal(rows.at(-1).outer, 1)
    assert.ok(Math.abs(rows.reduce((s, r) => s + r.mass, 0) / item.body.mass - 1) < 1e-10)
    assert.deepEqual(specimen(JSON.parse(JSON.stringify(item.inventory))), item)
  }
})
test('growth and impact copies include buried water and metal without guessing surface pressure', () => {
  for (const [x, y, base, range] of Object.values(experiments)) {
    for (const item of grid({ x, y, base: { ...defaults, ...base }, range, age: 4500 })) {
      const copy = specimen(fromItem(item, 32))
      assert.equal(copy.inventory.pressure, null)
      assert.equal(copy.body.mass, item.body.mass)
      assert.ok(['Unknown', 'No exposed surface'].includes(copy.taxonomy.surface))
    }
  }
  const item = collision({ ...preset('Moon-forming analogue'), mix: 85, sink: 20 })
  const q = fromItem(item, 0)
  assert.ok(Math.abs(q.water - (100 * item.impact.water) / item.body.mass) < 1e-10)
  assert.ok(Math.abs(q.metal - (100 * (item.impact.core + item.impact.mixedMetal)) / item.body.mass) < 1e-10)
})
test('seeded liquid mask tracks surface coverage and survives rotation', () => {
  const world = specimen(blank)
  const a = worldSampler(world, 811),
    b = worldSampler(world, 811, 0, Math.PI / 2)
  const dry = worldSampler(specimen({ ...blank, coverage: 0 }), 811)
  assert.deepEqual(a(0, 1, 0), b(0, 1, 0))
  let ocean = 0
  for (let i = 0; i < 4096; i++) {
    const y = 1 - (i + 0.5) / 2048,
      r = Math.sqrt(1 - y * y),
      t = 2.4 * i
    const pos = [r * Math.cos(t), y, r * Math.sin(t)]
    if (a(...pos).relief !== dry(...pos).relief) ocean++
  }
  assert.ok(Math.abs(ocean / 4096 - 0.71) < 0.04)
})
