import test from 'node:test'
import assert from 'node:assert/strict'
import { blank, specimen, fromItem } from '../src/classification.js'
import { climates, pressureClass, saturation } from '../src/climate.js'
import { csv, scenarios } from '../src/scenarios.js'
import { collision, preset } from '../src/impact.js'
const world = (q) => specimen({ ...blank, ...q })
const check = (q) => world(q).taxonomy.check
test('surface temperature controls the name, growth code and shell, with a labeled equilibrium fallback', () => {
  const venus = world(climates.Venus)
  assert.equal(
    venus.taxonomy.name,
    'Hot · Dry · Rocky · Earth class · Dense CO₂ atmosphere · Runaway greenhouse',
  )
  assert.equal(venus.taxonomy.delta, 510.4)
  assert.equal(venus.taxonomy.check.status, 'Pass')
  assert.equal(
    world(climates.Mercury).taxonomy.name,
    'Warm · Airless · Metal-rich · Sub-Earth class · Radiative',
  )
  const proxy = world({ ...climates.Venus, temp: null })
  assert.equal(proxy.body.temp, 226.6)
  assert.notEqual(venus.body.code, proxy.body.code)
  assert.match(proxy.taxonomy.name, /Cool \(equilibrium\)/)
  assert.equal(proxy.taxonomy.check.status, 'Review')
  assert.equal(world({ temp: 1500, equilibrium: 200 }).shell.kind, 'lava')
  const q = fromItem(collision(preset('Moon-forming analogue')), 32)
  assert.equal(q.temp, null)
  assert.equal(world(q).taxonomy.basis, 'Equilibrium')
})
test('pressure classes, old recipes and missing or invalid temperature pairs', () => {
  assert.deepEqual([null, 0, 1e-9, 0.001, 0.1, 10, 100].map(pressureClass), [
    'Unknown',
    'Airless',
    'Trace',
    'Thin',
    'Moderate',
    'Dense',
    'Massive',
  ])
  const { atmosphere, equilibrium, heating, ...legacy } = blank
  assert.deepEqual(specimen(legacy), world({}))
  for (const q of [
    { temp: null, equilibrium: null },
    { equilibrium: -1 },
    { equilibrium: NaN },
    { heating: 'ice' },
    { atmosphere: 'invalid' },
  ])
    assert.throws(() => world(q))
  assert.equal(check({ heating: 'Greenhouse', pressure: 0, coverage: 0 }).status, 'Excluded')
  assert.equal(world({ temp: 737, equilibrium: 226.6 }).taxonomy.heating, 'Unknown')
})
test('screen pure liquids without extrapolating beyond the fit', () => {
  assert.ok(Math.abs(saturation('Water', 298) - 0.0314) < 0.0002)
  assert.ok(Math.abs(saturation('Methane', 111.7) - 1.01) < 0.03)
  assert.ok(Math.abs(saturation('Ammonia', 240) - 1.03) < 0.04)
  assert.equal(saturation('Water', 600), null)
  assert.equal(check({ temp: 600, pressure: 210 }).status, 'Review')
  assert.equal(check({ temp: 288, liquid: 'Hydrocarbons' }).status, 'Review')
  assert.equal(check({ pressure: null }).status, 'Review')
  assert.equal(check({ temp: 390, pressure: 1 }).status, 'Excluded')
  assert.equal(check({ temp: 390, pressure: 10 }).status, 'Pass')
  assert.equal(check({ temp: 288, pressure: saturation('Water', 288) }).status, 'Review')
  assert.equal(check({ temp: 240, pressure: 1 }).status, 'Excluded')
  assert.equal(check({ temp: 700, pressure: 300 }).status, 'Excluded')
  assert.equal(
    check({ temp: 94, atmosphere: 'N₂', pressure: 1.5, carbon: 1, liquid: 'Methane' }).status,
    'Pass',
  )
  assert.equal(check({ temp: 220, pressure: 1, other: 1, liquid: 'Ammonia' }).status, 'Pass')
  assert.equal(check({ temp: 288, pressure: 92, atmosphere: 'CO₂', coverage: 0 }).status, 'Review')
  assert.equal(check({ coverage: 0, pressure: 0 }).status, 'Pass')
  assert.equal(check({ coverage: 100, depth: 220, floor: 'VII' }).status, 'Excluded')
  assert.equal(check({ coverage: 100, depth: 220, floor: 'VII', water: 55 }).status, 'Pass')
})
test('the scenario table covers all six families and each row replays with its verdict', () => {
  const rows = scenarios()
  assert.equal(rows.length, (4 * 8 + 2) * 9 * 7)
  assert.equal(new Set(rows.map((r) => JSON.stringify(r.q))).size, rows.length)
  assert.equal(new Set(rows.map((r) => r.t.composition)).size, 6)
  assert.equal(new Set(rows.map((r) => r.t.thermal)).size, 7)
  assert.equal(new Set(rows.map((r) => r.t.check.status)).size, 3)
  for (const { q, t } of rows) {
    assert.deepEqual(specimen(q).taxonomy, t)
    if (t.check.status !== 'Pass') assert.ok(t.check.reasons.length)
    if (q.coverage > 0 && (t.hidden || q.pressure < 1e-9)) assert.equal(t.check.status, 'Excluded')
  }
  const venus = world(climates.Venus)
  const fixed = { world: venus.inventory, thermal: true, air: true, body: true }
  const subset = scenarios(fixed)
  assert.equal(subset.length, 7)
  assert.ok(subset.every(({ q }) => q.temp === 737 && q.pressure === 92 && q.mass === 0.815))
  assert.ok(subset.slice(1).every(({ t }) => t.check.status === 'Excluded'))
  const single = scenarios({ ...fixed, surface: true })
  assert.deepEqual(single, [{ id: 1, q: venus.inventory, t: venus.taxonomy }])
  const file = csv(single, 1729)
  assert.equal(file.split('\r\n').length, 2)
  assert.ok(file.includes('"1729","Pass"') && file.includes(venus.taxonomy.name))
})

test('exposed frost stays independent of pressure and bulk water', () => {
  const frost = world(climates['Frost plains'])
  const q = frost.inventory
  const { surfaceIce, ...older } = q
  assert.equal(specimen(older).taxonomy.regime, 'Dry ground')
  assert.throws(() => world({ surfaceIce: 'Slush' }))
  assert.equal(frost.taxonomy.pressure, 'Trace')
  assert.equal(frost.taxonomy.regime, 'Volatile ice')
  assert.equal(world({ ...q, pressure: 0 }).taxonomy.regime, 'Volatile ice')
  assert.equal(world({ ...q, surfaceIce: 'Water ice' }).taxonomy.regime, 'Ice crust')
  assert.equal(world({ ...q, coverage: 10 }).taxonomy.regime, 'Coastlands')
  assert.equal(world({ ...q, coverage: 100 }).taxonomy.ice, 'Unspecified')
  assert.equal(world({ ...q, gas: 5 }).taxonomy.ice, 'Unspecified')
  assert.equal(check({ ...q, other: 0 }).status, 'Excluded')
  const [locked] = scenarios({ world: q, body: true, thermal: true, air: true, surface: true })
  assert.equal(locked.q.surfaceIce, surfaceIce)
})
