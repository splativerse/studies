import test from 'node:test'
import assert from 'node:assert/strict'
import { climates, classify } from '../src/climate.js'
import {
  settings,
  survey,
  initial,
  references,
  sites,
  forms,
  anomalies,
  between,
  localWeather,
  transect,
} from '../src/model.js'
import { validate } from '../../plantae/src/model.js'
import { restore } from '../../plantae/src/array.js'
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-8)
test('all 30 reference climates classify correctly and carry environmental values', () => {
  assert.equal(references().length, 30)
  assert.deepEqual(Object.keys(sites).sort(), Object.keys(climates).sort())
  for (const e of references()) {
    const weather = { temp: e.monthlyTemperatureC, rain: e.monthlyPrecipitationMm }
    assert.equal(classify(weather), e.code)
    assert.equal(weather.temp.length, 12)
    assert.equal(weather.rain.length, 12)
    assert.ok(e.pressureKPa > 60 && e.pressureKPa < 102)
    close(e.annualTemperatureC + 273.15, e.annualTemperatureK)
    assert.ok(e.surfaceSolarWm2 > 0 && e.thermalEmissionWm2 > 0)
    for (const item of e.growthForms) assert.ok(forms[item.id])
    close(
      e.growthForms.reduce((n, f) => n + f.weight, 0),
      e.code === 'EF' ? 0 : 1,
    )
    const s = survey({ ...initial, from: e.code, spread: 0, position: 0, stones: 0 })
    assert.deepEqual(s.weights, [{ code: e.code, n: 512, weight: 1 }])
    assert.equal(s.bare, e.code === 'EF' ? 1 : 0)
    assert.equal(s.environment.code, e.code)
    assert.ok(s.plots.every((p) => !!p.plant === (e.code !== 'EF')))
  }
})
test('classification discriminates seasonality and aridity and temperature', () => {
  assert.equal(classify({ temp: Array(12).fill(25), rain: Array(12).fill(1) }), 'BWh')
  assert.equal(classify({ temp: Array(12).fill(25), rain: Array(12).fill(60) }), 'Af')
  const dry = climates.Csa
  assert.equal(classify({ ...dry, rain: dry.rain.slice(6).concat(dry.rain.slice(0, 6)) }), 'Cwa')
  assert.equal(classify({ temp: Array(12).fill(-2), rain: Array(12).fill(50) }), 'EF')
})
test('local spread preserves each monthly mean, mixes nearby zones and leaves endpoints intact', () => {
  const draws = anomalies(71, 75)
  const a = between('Cfb', 'Dfc', 0.35)
  const samples = draws.map((d) => localWeather(a, d))
  for (const k of ['temp', 'rain'])
    a[k].forEach((v, i) => close(v, samples.reduce((s, d) => s + d[k][i], 0) / samples.length))
  const cols = transect(initial)
  assert.ok(cols[12].length > 1)
  for (const col of cols)
    close(
      col.reduce((s, d) => s + d.weight, 0),
      1,
    )
  assert.equal(classify(between('Cfb', 'Dfc', 0)), 'Cfb')
  assert.equal(classify(between('Cfb', 'Dfc', 1)), 'Dfc')
})
test('survey replay yields normalized weights and valid Plantae recipes for mixed zones and both seed extremes', () => {
  assert.deepEqual(survey(initial), survey({ ...initial }))
  assert.notDeepEqual(survey(initial).plots, survey({ ...initial, seed: 14 }).plots)
  for (const seed of [0, 4294967295])
    for (const from of Object.keys(sites)) {
      const s = survey({ ...initial, seed, from, to: 'ET', position: 5, spread: 100, age: 91 })
      close(
        s.plants.reduce((n, p) => n + p.weight, s.bare),
        1,
      )
      assert.equal(s.plots.length, 32)
      for (const p of [...s.plants, ...s.plots.map((d) => d.plant).filter(Boolean)]) {
        validate(p.seed, p.parameters)
        assert.equal(p.parameters.age, 91)
        assert.deepEqual(restore(p).base, p.parameters)
      }
    }
  for (const invalid of [
    { from: 'XX' },
    { from: ['Af'] },
    { position: 101 },
    { spread: -1 },
    { seed: 4294967296 },
    { age: NaN },
  ]) {
    assert.throws(() => settings({ ...initial, ...invalid }))
  }
})

test('environmental units and local inputs survive the survey export', () => {
  const ice = references().find((e) => e.code === 'EF')
  assert.equal(ice.growingMonths, 0)
  assert.equal(ice.growingTemperatureC, null)
  assert.equal(ice.soilWaterFraction, null)
  const s = JSON.parse(JSON.stringify(survey(initial)))
  for (const { environment: e, plant } of s.plots) {
    assert.equal(plant.parameters.pressure, e.pressureKPa)
    assert.equal(plant.parameters.wetness, e.wetness)
    assert.equal(plant.parameters.soil, e.soil)
    assert.equal(plant.parameters.temp, e.growingTemperatureC)
    assert.ok(e.soilWaterFraction > 0 && e.soilWaterFraction < 1)
    assert.equal(e.stellarFluxWm2, 1361)
    assert.ok(e.daylightPPFD > 0)
    assert.ok(Math.abs(e.annualPrecipitationMm - e.monthlyPrecipitationMm.reduce((a, v) => a + v, 0)) < 0.001)
  }
})

test('prairie changes across rainfall bands and community choices preserve local climate', () => {
  const path = { ...initial, habitat: 'Grassland', from: 'BSk', to: 'Cfb', spread: 0 }
  for (const [position, band, first] of [
    [0, 'Shortgrass', 'grama'],
    [27, 'Mixed-grass', 'little'],
    [70, 'Tallgrass', 'big'],
  ]) {
    const s = survey({ ...path, position })
    assert.deepEqual(s.habitats, { [band]: 1 })
    assert.equal(s.plants[0].id, first)
    for (const p of s.plants) validate(p.seed, p.parameters)
    assert.deepEqual(survey(JSON.parse(JSON.stringify(s)).settings), s)
  }
  const s = survey({ ...path, position: 27, spread: 55 })
  assert.ok(s.habitats.Shortgrass && s.habitats.Tallgrass && s.habitats['Mixed-grass'])
  close(
    s.plants.reduce((v, p) => v + p.weight, 0),
    1,
  )
  for (const p of s.plants)
    close(
      Object.values(p.origins).reduce((v, w) => v + w, 0),
      p.weight,
    )
  for (const habitat of ['Woodland', 'Wet meadow', 'Shrubland', 'Reference']) {
    const other = survey({ ...s.settings, habitat })
    if (habitat === 'Wet meadow') assert.ok(other.environment.wetness >= 63)
    assert.deepEqual(s.weights, other.weights)
    assert.deepEqual(s.soils, other.soils)
    assert.notDeepEqual(s.plants, other.plants)
    assert.deepEqual(
      survey({ ...path, from: 'EF', position: 0, habitat }).plants.map((p) => p.id),
      ['mat'],
    )
  }
  assert.throws(() => settings({ ...initial, habitat: 'Unknown' }))
})

test('gravity carries through surveys, plot settings and handoff while climate stays fixed', () => {
  const normal = survey(initial)
  const heavy = survey({ ...initial, gravity: 2 })
  assert.equal(normal.environment.gravityG, 1)
  assert.equal(heavy.environment.gravityG, 2)
  assert.deepEqual(normal.weights, heavy.weights)
  assert.deepEqual(heavy, survey(JSON.parse(JSON.stringify(heavy.settings))))
  for (const p of [...heavy.plants, ...heavy.plots.map((d) => d.plant).filter(Boolean)]) {
    assert.equal(p.parameters.gravity, 2)
    assert.equal(restore(p).base.gravity, 2)
    const old = structuredClone(p)
    delete old.parameters.gravity
    assert.equal(restore(old).base.gravity, 1)
  }
  assert.throws(() => survey({ ...initial, gravity: 10 }))
})
