import { precipitation } from '../src/deposits.js'
import assert from 'node:assert/strict'
import test from 'node:test'
import { surveySnow } from '../src/snow-survey.js'
import { placeSnow, retention } from '../src/snow-placement.js'

const n = 257
const grid = (fn) => Float32Array.from({ length: n * n }, (_, i) => fn(i % n, Math.floor(i / n)))
const source = {
  heightM: grid((x, y) => 50 * Math.sin(x / 13) + 4 * y + (x > 127 ? 100 : 0)),
  wet: grid((x, y) => Number(x + y < 85)),
  mass: grid((x, y) => (2 * x + y) % 29),
  persistent: grid((x, y) => ((2 * x + y) % 29) * 0.4),
}
function slice(frame, index) {
  const values = {}
  for (const [key, data] of Object.entries(source))
    values[key] = Float32Array.from(
      { length: frame.width * frame.height },
      (_, i) => data[index(i % frame.width, Math.floor(i / frame.width))],
    )
  return { ...frame, ...values }
}
const left = slice({ east: 0, south: 0, width: 135, height: n, turn: 0 }, (x, y) => y * n + x)
const right = slice({ east: n - 1, south: 0, width: n, height: 136, turn: 1 }, (x, y) => x * n + n - 1 - y)
const forcing = { gravity: 9.81, windEast: 17, windSouth: 1, poleward: 0.5 }

test('overlapping rotated 90 m charts share both budgets and the terrain stencil', () => {
  const ref = placeSnow({ ...source, n, preference: retention(source.heightM, n, forcing) })
  const result = surveySnow(n, [left, right], forcing)
  const replay = surveySnow(n, [right, left], forcing)
  const a = result.page({ east: 96, south: 0, width: 65, height: 65, turn: 0 })
  const b = replay.page({ east: 160, south: 0, width: 65, height: 65, turn: 1 })
  for (const [key, input] of [
    ['snowKgM2', source.mass],
    ['persistentSnowKgM2', source.persistent],
  ]) {
    assert.deepEqual(result[key], ref[key])
    assert.deepEqual(replay[key], ref[key])
    const sum = input.reduce((s, v, i) => (source.wet[i] ? s : s + v), 0)
    assert.ok(Math.abs(result[key].reduce((s, v) => s + v, 0) / sum - 1) < 1e-6)
    for (let x = 0; x < 65; x++)
      for (let y = 0; y < 65; y++) assert.equal(a[key][y * 65 + x], b[key][(64 - x) * 65 + y])
  }
})
test('disagreeing overlaps and incomplete budgets fail closed', () => {
  assert.throws(() => surveySnow(n, [left], forcing), /Incomplete/)
  const bad = { ...right, mass: right.mass.slice() }
  bad.mass[bad.width * 130]++
  assert.throws(() => surveySnow(n, [left, bad], forcing), /Conflicting/)
  assert.throws(() => surveySnow(n, [left, { ...right, turn: 4 }], forcing), /frame/)
})

test('methane phase, supply, terrain response and gravity vary independently', () => {
  const weather = { cover: 1, rh: 95, lift: 2.5, tower: 1 }
  const amount = (temp, changes = {}) => precipitation({ ...weather, temp, ...changes }, 'methane')
  assert.deepEqual(amount(90), { rain: 0, snow: 8 })
  assert.deepEqual(amount(90.69), { rain: 4, snow: 4 })
  assert.deepEqual(amount(91.2), { rain: 8, snow: 0 })
  assert.equal(amount(90, { rh: 0 }).snow, 0)
  assert.equal(amount(90, { cover: 0.5 }).snow, 4)
  const width = 25
  const heightM = Float32Array.from({ length: width ** 2 }, (_, i) => {
    const x = (i % width) - 12,
      y = Math.floor(i / width) - 12
    return 600 - 3 * (x * x + y * y)
  })
  const patch = {
    heightM,
    width,
    height: width,
    east: 0,
    south: 0,
    turn: 0,
    wet: new Uint8Array(width ** 2),
    persistent: new Float32Array(width ** 2),
  }
  const placed = (change, supply = 8) =>
    surveySnow(width, [{ ...patch, mass: new Float32Array(width ** 2).fill(supply) }], {
      gravity: 1.35,
      windEast: 14,
      windSouth: 0,
      poleward: 0,
      ...change,
    }).snowKgM2
  const east = placed({}),
    west = placed({ windEast: -14 }),
    heavy = placed({ gravity: 9.81 })
  const north = placed({ windEast: 0, poleward: 1 }),
    south = placed({ windEast: 0, poleward: -1 })
  const middle = 12 * width + 12
  assert.ok(east[middle + 4] > west[middle + 4])
  assert.ok(east[middle + 4] > heavy[middle + 4])
  assert.ok(north[middle - 4 * width] > south[middle - 4 * width])
  assert.deepEqual(
    placed({}, 4),
    east.map((v) => v / 2),
  )
  assert.ok(placed({}, 0).every((v) => v === 0))
})
