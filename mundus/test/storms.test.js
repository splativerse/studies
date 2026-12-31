import { sample } from '../../atmos/src/flow.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { unzipSync, strFromU8 } from 'three/addons/libs/fflate.module.js'
import { experiment, preset, planetLimits } from '../src/model.js'
import { profile, pressureChannels } from '../src/storms.js'
import { packet } from '../src/packet.js'
import { restore } from '../../atmos/src/atlas.js'

const p = {
  ...preset('Open ocean'),
  systems: 'paired',
  left: 'warm',
  layer: 'pressure',
  vortexCore: 0.35,
  cyclone: 2,
}
const run = experiment(p),
  pair = run.frame()
const b = pair[1],
  map = b.field.stormMap,
  e = map.active
function eastward(event, km, radius = p.radiusKm) {
  const [x, y, z] = event.xyz
  const c = Math.cos(km / radius),
    s = Math.sin(km / radius) / Math.hypot(x, z)
  return [x * c - z * s, y * c, z * c + x * s]
}

test('subgrid eye, wall, gradient and a live Atmos parcel agree at the same direction', () => {
  assert.equal(e.id, 'ventus1/1729/V2')
  assert.ok(e.eyeKm > 30 && e.eyeKm < 60 && e.eyeKm < 2 * e.windRadiusKm)
  const eye = b.parcelAt(7, e.xyz),
    wall = b.parcelAt(8, eastward(e, e.windRadiusKm))
  assert.ok(eye.local.wind < 0.001 && !eye.recipe)
  assert.ok(wall.local.wind > 50 && wall.local.wind < 70)
  assert.ok(wall.local.rh > eye.local.rh && wall.local.lift > eye.local.lift)
  assert.equal(wall.local.stormId, e.id)
  restore(wall.recipe)
  const point = (offset) => eastward(e, e.windRadiusKm + offset)
  const difference = (map.at(...point(0.01)).anomalyHpa - map.at(...point(-0.01)).anomalyHpa) * 5000
  const g = map.at(...point(0))
  const tangent = point(0.01).map((v, i) => ((v - point(-0.01)[i]) * p.radiusKm) / 0.02)
  assert.ok(Math.abs(g.gx * tangent[0] + g.gy * tangent[1] + g.gz * tangent[2] - difference) < 0.001)
  assert.equal(profile(e, 0).windMS, 0)
  assert.ok(map.events.some((s) => s.anomalyHpa > 0))
})

test('placement, phase and pressure replay across a seek and export independently of camera', () => {
  const far = run.frame(1000001.25)[1].field.stormMap
  assert.equal(far.active.id, e.id)
  assert.notDeepEqual(far.active.xyz, e.xyz)
  const replay = run.frame()[1]
  assert.deepEqual(replay.field.stormMap.data, map.data)
  const xyz = eastward(e, e.windRadiusKm * 3)
  assert.deepEqual(replay.parcelAt(7, xyz), b.parcelAt(7, xyz))
  const files = unzipSync(packet(p, pair, run.source))
  const { grids, sides } = JSON.parse(strFromU8(files['manifest.json']))
  assert.deepEqual(grids[sides[1].pressure], pressureChannels)
  assert.equal(files[sides[1].pressure].length, 128 * 65 * 4 * 4)
  assert.deepEqual(sides[1].pressureModel.events, map.events)
})

test('rotation, atmospheric density, planet scale and arm override are independent controls', () => {
  const testCase = (options) => experiment({ ...p, ...options }).frame()[1].field.stormMap.active
  const large = testCase({ radiusKm: p.radiusKm * 2 }),
    weak = testCase({ dropPct: 2 }),
    fast = testCase({ dayHours: 3 })
  assert.equal(large.eyeKm, 2 * e.eyeKm)
  for (const other of [large, weak, fast]) {
    assert.ok(other.angularSpeedRadS < e.angularSpeedRadS)
    assert.ok(other.arms < e.arms)
  }
  const manual = testCase({ arms: 6, eyePct: 0.3 })
  assert.equal(manual.arms, 6)
  assert.equal(manual.eyeKm, e.eyeKm / 2)
  assert.equal(manual.windRadiusKm, e.windRadiusKm)
  assert.equal(manual.angularSpeedRadS, e.angularSpeedRadS)
  const giant = experiment({ ...preset('Narrow jets'), cyclone: 2 }).frame()[1].field.stormMap
  assert.equal(giant.baseline, 8000)
  assert.notEqual(giant.active.density, e.density)
  const methane = experiment({ ...preset('Methane lakes'), coverage: 100, cyclone: 2 }).frame()[1].field
    .stormMap
  assert.ok(methane.active.density > e.density)
  assert.throws(() => experiment({ ...p, gravity: planetLimits(p.medium).gravity.max + 1 }))
})

test('inactive storms stay inactive on dry land, ice, vacuum and high pressure centres', () => {
  for (const option of [
    { right: 'dry' },
    { right: 'ice' },
    { humidity: 0 },
    { systems: 'highs' },
    { eddies: 0 },
    { dropPct: 0 },
  ]) {
    const side = experiment({ ...p, ...option }).frame()[1]
    assert.equal(side.field.stormMap.active, undefined)
  }
  assert.equal(experiment(preset('Bare rock')).frame()[1].field.stormMap, undefined)
})

test('persistent ovals bend the actual jets and keep their identity across seeks', () => {
  const q = preset('Narrow jets')
  const run = experiment(q)
  const [a, b] = run.frame()
  const off = experiment({ ...q, ovalChance: 0 }).frame()
  const [oval] = b.field.ovals
  assert.equal(oval.id, 'ventus1/1729/P1')
  assert.equal(oval.kind, 'high')
  assert.equal(b.parcelAt(17, oval.xyz).local.stormId, oval.id)
  assert.ok(!off[1].field.stormMap.events.some((e) => e.persistent))
  for (const [i, side] of [a, b].entries()) {
    assert.deepEqual(
      side.field.stormMap.events.filter((e) => !e.persistent),
      off[i].field.stormMap.events,
    )
    let wind = 0,
      humidity = 0
    for (let j = 0; j < side.sites.length; j++) {
      wind = Math.max(wind, Math.abs(side.sites[j].local.wind - off[i].sites[j].local.wind))
      humidity = Math.max(humidity, Math.abs(side.sites[j].local.rh - off[i].sites[j].local.rh))
    }
    assert.ok(wind > 10 && humidity > 1)
  }
  const far = run.frame(1000001.5)[1].field.ovals[0]
  assert.equal(far.id, oval.id)
  assert.notDeepEqual(far.xyz, oval.xyz)
  assert.deepEqual(run.frame()[1].field.data, b.field.data)
  const map = b.field.stormMap,
    point = (km) => eastward(oval, km, q.radiusKm)
  const g = map.at(...point(5000))
  const diff = (map.at(...point(5001)).anomalyHpa - map.at(...point(4999)).anomalyHpa) * 50
  const tangent = point(5001).map((x, i) => ((x - point(4999)[i]) * q.radiusKm) / 2)
  assert.ok(Math.abs(diff - (g.gx * tangent[0] + g.gy * tangent[1] + g.gz * tangent[2])) < 1e-5)
})

test('reversing a persistent storm changes both flanking jets outside the cloud rim', () => {
  const q = preset('Narrow jets')
  const atRate = (ovalRate) => experiment({ ...q, ovalRate }).frame()
  const still = atRate(0),
    forward = atRate(5),
    reverse = atRate(-5)
  const { xyz, scale } = still[1].field.ovals[0]
  const [x, y, z] = xyz,
    r = Math.hypot(x, z)
  function east(field, offset) {
    assert.deepEqual(field.ovals[0].xyz, xyz)
    const a = Math.asin(y) + offset * scale
    const [vx, , vz] = sample(field, (x / r) * Math.cos(a), Math.sin(a), (z / r) * Math.cos(a))
    return (vz * x - vx * z) / r
  }
  for (const i of [0, 1]) {
    for (const flank of [-1, 1]) {
      const at = (pair) => east(pair[i].field, flank * 1.25)
      assert.ok(flank * (at(reverse) - at(still)) > 20)
      assert.ok(flank * (at(still) - at(forward)) > 20)
    }
  }
  // Direct forcing has compact support. The solver can carry its wake farther.
  assert.equal(east(still[0].field, 2.6), east(forward[0].field, 2.6))
})
