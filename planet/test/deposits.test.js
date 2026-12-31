import test from 'node:test'
import assert from 'node:assert/strict'
import { unzipSync, strFromU8 } from 'three/addons/libs/fflate.module.js'
import { width, height, gridPoint, stride, seconds } from '../../atmos/src/flow.js'
import { weather } from '../../atmos/src/weather.js'
import { experiment, preset, vary, varyPlanet } from '../src/model.js'
import { channels, surface } from '../src/ventus.js'
import { depositChannels, precipitationChannels, precipitation, seasonAt } from '../src/deposits.js'
import { packet } from '../src/packet.js'

const p = preset('Snow line')
const run = experiment(p)
const [a, b] = run.frame()
const n = depositChannels.length
const total = (field, key) => {
  const channel = depositChannels.indexOf(key)
  assert.ok(channel >= 0)
  let sum = 0
  for (let i = channel; i < field.deposits.data.length; i += n) sum += field.deposits.data[i]
  return sum
}
test('the same wind and seasonal forcing reach different clouds over snow and open ground', () => {
  assert.equal(a.field.data, b.field.data)
  assert.equal(a.field.deposits, undefined)
  assert.equal(a.field.season.heat(0.7), b.field.season.heat(0.7))
  const ref = a.sites[p.site],
    s = b.sites[p.site]
  assert.equal(s.seed, ref.seed)
  assert.deepEqual(s.xyz, ref.xyz)
  assert.ok(s.local.snowKgM2 > 0 && s.local.persistentSnowKgM2 === 0)
  assert.ok(s.local.temp < ref.local.temp && s.local.lift < ref.local.lift)
  assert.notEqual(s.local.rh, ref.local.rh)
  assert.notEqual(s.kind, ref.kind)
  assert.notDeepEqual(a.field.upper.data, b.field.upper.data)
  assert.ok(total(b.field, 'persistentSnowKgM2') > 0)
  assert.ok(total(b.field, 'meltKgM2Day') > 0)
  const ground = b.field.boundary.data
  let frozen = 0
  for (let i = 0; i < width * height; i++) {
    const j = i * channels.length
    if (b.field.deposits.ice(i) !== 1) continue
    frozen++
    assert.equal(ground[j + 1], 1)
    for (const k of [3, 4, 8, 9, 10]) assert.equal(Math.abs(ground[j + k]), 0)
  }
  assert.ok(frozen > 0)
})

test('a ridge removes moisture from the far side of an otherwise identical coast', () => {
  const cells = width * height,
    radiusKm = 6371
  const field = { settings: { radiusKm, pressure: 1000 }, data: new Float32Array(cells * stride) }
  const terrain = { wet: new Uint8Array(cells), heightKm: new Float32Array(cells) }
  // One step per longitude cell on the equator. Cross the seam eastward.
  const speed = (Math.tan((2 * Math.PI) / width) * radiusKm * 1000) / seconds
  for (let i = 0; i < cells; i++) {
    const [x, , z] = gridPoint(i)
    field.data[i * stride] = -z * speed
    field.data[i * stride + 2] = x * speed
    if (i % width >= width - 16) terrain.wet[i] = 1
    if (i % width === 2) terrain.heightKm[i] = 3
  }
  function fetch(mask, col) {
    const f = surface(field, mask, terrain, run.source, null, 0, seasonAt(p, 0))
    return f.data[(32 * width + col) * channels.length + channels.indexOf('fetch')]
  }
  assert.equal(fetch('mixed', 1), fetch('flat', 1))
  const lee = fetch('mixed', 4)
  assert.ok(lee > 0 && lee < 0.3 * fetch('flat', 4))
})

test('annual deposits interpolate through the wrap and replay after a distant seek', () => {
  const at = (tick) => run.frame(tick)[1].field.deposits.data
  const year = 8 * p.yearDays
  const start = at(0),
    winter = at((year * 7) / 8),
    half = at((year * 15) / 16)
  assert.notDeepEqual(start, winter)
  for (let i = 0; i < half.length; i++) assert.equal(half[i], Math.fround((start[i] + winter[i]) / 2))
  assert.deepEqual(at(p.tick + year), b.field.deposits.data)
  const far = 1000001.5
  const replay = run.frame(far)[1],
    cold = experiment(p).frame(far)[1]
  assert.deepEqual(replay.field.deposits.data, cold.field.deposits.data)
  assert.deepEqual(replay.sites, cold.sites)
  assert.deepEqual(at(p.tick), b.field.deposits.data)
  const d = b.field.deposits
  for (const row of [0, height - 1]) {
    for (let i = 1; i < width; i++) {
      const j = (row * width + i) * n
      for (let k = 0; k < n; k++) assert.equal(d.data[j + k], d.data[row * width * n + k])
    }
  }
  const left = {},
    right = {}
  d.sample(0.8, 0.6, -1e-10, left)
  d.sample(0.8, 0.6, 1e-10, right)
  for (const key of depositChannels) assert.ok(Math.abs(left[key] - right[key]) < 1e-4)
})

test('seeded retention, heating and chemistry constrain deposits', () => {
  const side = (changes) => experiment({ ...p, ...changes }).frame()[1].field
  const other = side({ depositSeed: 217 })
  assert.deepEqual(other.data, b.field.data)
  assert.notDeepEqual(other.deposits.data, b.field.deposits.data)
  assert.ok(total(side({ insolation: 140 }), 'persistentSnowKgM2') < total(b.field, 'persistentSnowKgM2'))
  const dry = side({ humidity: 0, seed: 88, radiusKm: 3400 })
  assert.equal(total(dry, 'snowKgM2'), 0)
  assert.ok(total(dry, 'seaIceCover') > 0)
  const methane = side({ ...preset('Methane lakes'), deposits: 'both' })
  assert.ok(total(methane, 'snowKgM2') > 0)
  assert.equal(total(methane, 'seaIceCover'), 0)
  for (const name of ['Wide belts', 'Bare rock'])
    assert.equal(side({ ...preset(name), deposits: 'both' }).deposits, undefined)
  assert.equal(vary(p, 42).depositSeed, p.depositSeed)
  assert.notEqual(varyPlanet(p, 42).depositSeed, p.depositSeed)
  for (const changes of [
    { yearDays: 0 },
    { deposits: 'unknown' },
    { axialTilt: 91 },
    { depositSeed: -1 },
    { insolation: Infinity },
  ])
    assert.throws(() => experiment({ ...p, ...changes }))
})

test('field export preserves named grids and sampled rain and snow rates', () => {
  const zip = unzipSync(packet(p, [a, b], run.source))
  const { grids, sides } = JSON.parse(strFromU8(zip['manifest.json']))
  assert.equal(sides[0].deposits, undefined)
  assert.deepEqual(grids[sides[1].deposits], depositChannels)
  assert.deepEqual(zip[sides[1].deposits], new Uint8Array(b.field.deposits.data.buffer))
  for (const [i, { field }] of [a, b].entries()) {
    const file = sides[i].precipitation
    assert.deepEqual(grids[file], precipitationChannels)
    const grid = new DataView(zip[file].buffer, zip[file].byteOffset, zip[file].byteLength)
    assert.equal(grid.byteLength, width * height * 8)
    const { at } = weather(field)
    let rainTotal = 0,
      snowTotal = 0
    for (let j = 0; j < width * height; j++) {
      const { rain, snow } = precipitation(at(...gridPoint(j)), p.medium)
      assert.ok(rain >= 0 && snow >= 0 && rain + snow <= 8.00001)
      assert.equal(grid.getFloat32(j * 8, true), Math.fround(rain))
      assert.equal(grid.getFloat32(j * 8 + 4, true), Math.fround(snow))
      rainTotal += rain
      snowTotal += snow
    }
    assert.ok(rainTotal > 0 && snowTotal > 0)
  }
})
