import test from 'node:test'
import assert from 'node:assert/strict'
import { retention, placeSnow, snowPage } from '../src/snow-placement.js'
import { snowInputs } from '../scripts/snow.js'
import { snowChart, snowExample, snowFiles } from '../src/snow-chart.js'
import { experiment } from '../src/model.js'

const forcing = { gravity: 9.8, windEast: 18, windSouth: 0, poleward: 0 }
function chart(n = 257) {
  const heightM = Float32Array.from(
    { length: n * n },
    (_, i) => 500 + 150 * Math.cos((i % n) / 9) + 100 * Math.sin(Math.floor(i / n) / 6),
  )
  const mass = heightM.map((_, i) => (i % 9 === 0 ? 0 : 1 + (i % 13)))
  const persistent = mass.map((m, i) => (m * (i % 5)) / 4)
  const wet = Uint8Array.from(mass, (_, i) => i % 11 === 0)
  return { n, mass, persistent, wet, preference: retention(heightM, n, forcing) }
}

test('redistribute two stores without inventing supply or changing the wet mask', () => {
  const input = chart()
  const copy = structuredClone(input)
  const { mass, persistent, wet, preference } = input
  const placed = placeSnow(input)
  assert.deepEqual(input, copy)
  assert.deepEqual(placeSnow(copy), placed)
  for (const [source, target] of [
    [mass, placed.snowKgM2],
    [persistent, placed.persistentSnowKgM2],
  ]) {
    const initial = source.reduce((s, v, i) => s + (wet[i] ? 0 : v), 0)
    const final = target.reduce((s, v) => s + v, 0)
    assert.ok(Math.abs(initial - final) < initial * 1e-6)
    for (let i = 0; i < target.length; i++) {
      if (wet[i] || !source[i]) assert.equal(target[i], 0)
      assert.ok(placed.persistentSnowKgM2[i] >= 0 && placed.persistentSnowKgM2[i] <= placed.snowKgM2[i])
    }
  }
  preference.fill(1)
  const uniform = placeSnow(input)
  assert.deepEqual(
    uniform.snowKgM2,
    mass.map((v, i) => (wet[i] ? 0 : v)),
  )
  assert.deepEqual(
    uniform.persistentSnowKgM2,
    persistent.map((v, i) => (wet[i] ? 0 : v)),
  )
  assert.notDeepEqual(uniform, placed)
})

test('shelter follows wind, gravity and mobility, aspect follows the hemisphere', () => {
  const n = 17
  const ew = Float32Array.from({ length: n * n }, (_, i) => 10 * (i % n))
  const ns = ew.map((_, i) => 10 * Math.floor(i / n))
  const centre = (heights, options) => retention(heights, n, { ...forcing, ...options })[144]
  assert.deepEqual(
    retention(ew, n, forcing),
    retention(
      ew.map((h) => h + 3000),
      n,
      forcing,
    ),
  )
  assert.ok(centre(ew, { windEast: -18 }) > centre(ew, {}))
  assert.ok(centre(ew, { gravity: 1.35 }) < centre(ew, {}))
  assert.equal(centre(ew, { mobility: 0 }), centre(ew, { windEast: 0 }))
  assert.ok(centre(ns, { poleward: 1 }) > centre(ns, { poleward: -1 }))
})

test('shared samples agree in either page order across a budget boundary', () => {
  const input = chart()
  const { n } = input
  for (const grid of Object.values(placeSnow(input))) {
    const page = (x) => snowPage(grid, n, x, 91)
    const first = page(64),
      second = page(128)
    assert.deepEqual(page(128), second)
    assert.deepEqual(page(64), first)
    for (let y = 0; y < 65; y++) assert.equal(first[65 * y + 64], second[65 * y])
    assert.throws(() => page(n - 64), /outside chart/)
  }
})

test('reject malformed climate and terrain inputs', () => {
  const input = chart(4)
  assert.throws(() => retention(input.mass, 4, { ...forcing, gravity: 0 }), /forcing/)
  assert.throws(() => retention(input.mass, 5, forcing), /terrain/)
  input.persistent[0] = 1
  assert.throws(() => placeSnow(input), /sample/)
  input.persistent[0] = 0
  input.mass[0] = NaN
  assert.throws(() => placeSnow(input), /sample/)
})

test('same local relief, different planetary supplies and no fallback for controls', () => {
  const water = snowInputs('water')
  const methane = snowInputs('methane')
  assert.equal(water.params.medium, 'water')
  assert.equal(methane.params.medium, 'methane')
  assert.deepEqual(water.heightM, methane.heightM)
  assert.ok(water.mass.some((v) => v > 0) && methane.mass.some((v) => v > 0))
  assert.notDeepEqual(water.mass, methane.mass)
  for (const name of ['warm', 'airless', 'dry']) {
    const input = snowInputs(name)
    assert.ok(input.mass.every((v) => v === 0) && input.persistent.every((v) => v === 0), name)
  }
})

test('a live polar chart uses body-fixed ground, excludes sea and replays across seasons', () => {
  const params = snowExample('water', 64, 905)
  const model = experiment(params)
  const initial = model.frame(0)[1].field
  const frame = model.frame(64)[1].field
  let samples = 0
  const chart = snowChart(params, initial, [0, 1, 0], {
    terrainId: 'test/905',
    ground(up) {
      assert.ok(Math.abs(Math.hypot(...up) - 1) < 1e-10)
      samples++
      return up[0] < 0 ? -100 : 500 + 10000 * up[2]
    },
  })
  const a = chart.place(frame)
  chart.place(model.frame(784)[1].field)
  const b = chart.place(model.frame(64)[1].field)
  assert.equal(samples, 256 * 256)
  assert.deepEqual(a.snowKgM2, b.snowKgM2)
  assert.deepEqual(a.persistentSnowKgM2, b.persistentSnowKgM2)
  assert.ok(a.wet.some(Boolean) && a.wet.some((v) => !v))
  assert.ok(a.snowKgM2.every((v, i) => !a.wet[i] || v === 0))
  const { manifest, files } = snowFiles(a, params, 'local')
  assert.equal(manifest.width, 256)
  assert.equal(manifest.terrain, 'test/905')
  assert.equal(new DataView(files['heightM.f32'].buffer).getFloat32(0, true), -100)
  assert.equal(files['snowKgM2.f32'].length, 256 * 256 * 4)
  assert.ok(chart.place({}).snowKgM2.every((v) => v === 0))
})
