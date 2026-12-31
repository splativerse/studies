import test from 'node:test'
import assert from 'node:assert/strict'
import { unzipSync, strFromU8 } from 'three/addons/libs/fflate.module.js'
import { createFlow, sample, width, height, stride } from '../../atmos/src/flow.js'
import { restore } from '../../atmos/src/atlas.js'
import { experiment, worlds, preset, vary, bandScale } from '../src/model.js'
import { reservoir } from '../src/inputs.js'
import { channels, trail } from '../src/ventus.js'
import { render } from '../src/render.js'
import { packet } from '../src/packet.js'

const p = preset('Mixed coast')
const pair = experiment(p).frame()
test('surface masks keep the wind, the 512 opportunity IDs and the seed stream', () => {
  const [a, b] = pair
  assert.equal(a.field.data, b.field.data)
  assert.equal(a.sites.length, 512)
  for (const { id, seed, xyz } of a.sites) {
    assert.deepEqual(b.sites[id].xyz, xyz)
    assert.equal(b.sites[id].seed, seed)
  }
  assert.ok(b.count > a.count)
  assert.ok(b.sites.some((s) => s.local.wet === 0 && s.local.fetch > 0 && s.recipe))
  assert.notDeepEqual(a.field.upper.data, b.field.upper.data)
})
test('Hydros supply depends on species and surface ice, independent of the shoreline', () => {
  const { warm, cold, ice } = reservoir('water')
  assert.ok(warm.supply > cold.supply && cold.supply > ice.supply)
  const methane = reservoir('methane')
  assert.ok(methane.ice.frozen > 0.8 && methane.ice.ice === 0 && methane.ice.supply > 0)
  for (const name of ['Open ocean', 'Pack ice', 'Methane lakes']) {
    const [a, b] = experiment(preset(name)).frame()
    assert.deepEqual(a.field.data, b.field.data)
    assert.ok(name === 'Pack ice' ? b.count < a.count : b.count > a.count)
  }
})
test('the two slopes respond oppositely at matched sites', () => {
  const [flat, hills] = experiment(preset('Rain shadow')).frame()
  for (const dir of [-1, 1]) {
    const ids = hills.sites.filter((s) => dir * s.local.riseKm > 0.2).map((s) => s.id)
    const cloudy = (a) => ids.filter((i) => a.sites[i].recipe).length
    assert.ok(ids.length > 50 && dir * (cloudy(hills) - cloudy(flat)) > 0)
  }
})
test('seeded circulation and subframes are independent of seek path', () => {
  const q = vary({ ...p, landSeed: 87, radiusKm: 3400 }, 414)
  assert.deepEqual(q, vary(q, 414))
  const run = experiment(q)
  for (const tick of [64, 64.25, 65, 1000001, 63.5, 64]) {
    const a = run.frame(tick)[1],
      b = experiment(q).frame(tick)[1]
    assert.deepEqual(a.field.data, b.field.data)
    assert.deepEqual(a.field.boundary.data, b.field.boundary.data)
    assert.deepEqual(a.field.upper.data, b.field.upper.data)
    assert.deepEqual(a.sites, b.sites)
    assert.deepEqual(render(a.field, 64, 23, 'cloud', 58), render(b.field, 64, 23, 'cloud', 58))
  }
})
test('day-scale currents pause on land and change supply without moving coastlines', () => {
  const still = experiment({ ...p, currentPct: 0 }).frame()[1].field
  const moving = pair[1].field
  assert.deepEqual(moving.data, still.data)
  const a = still.boundary.data,
    b = moving.boundary.data
  let changed = 0
  for (let i = 0; i < a.length; i += channels.length) {
    assert.equal(a[i], b[i])
    if (!b[i] || b[i + 1] > 0.5) assert.equal(Math.hypot(...b.slice(i + 8, i + 11)), 0)
    assert.equal(Math.hypot(...a.slice(i + 8, i + 11)), 0)
    if (a[i + 4] !== b[i + 4]) changed++
  }
  assert.ok(changed > 0)
})
test('turn off water vapour, vertical exchange or all air', () => {
  for (const q of [preset('Bare rock'), preset('Dry plateau'), { ...p, humidity: 0 }]) {
    for (const a of experiment(q).frame()) {
      assert.equal(a.count, 0)
      assert.ok(a.sites.every((s) => s.veil === 0))
    }
  }
  const one = experiment({ ...p, layers: 1 }).frame()[1]
  assert.equal(one.field.upper, undefined)
  const off = experiment({ ...p, coupling: 0 }).frame()[1]
  assert.deepEqual(one.sites, off.sites)
  assert.ok(pair[1].sites.some((s) => s.veil > 0))
})
test('opposed streams, one reversed band, equatorial separation and tangent trails', () => {
  const crossings = (jets) => {
    const f = createFlow({ jets, bands: 5, eddies: 0, exchange: 0 })('analytic', 64)
    const signs = []
    for (let i = 1; i < height - 1; i++) {
      const y = Math.sin(Math.PI * (i / 64 - 0.5))
      const sign = Math.sign(sample(f, Math.sqrt(1 - y * y), y, 0)[2])
      if (sign !== signs.at(-1)) signs.push(sign)
    }
    return signs.length - 1
  }
  assert.ok(crossings('alternating') > 8)
  assert.equal(crossings('single'), 2)
  const f = createFlow({ exchange: 0, polar: 1, lobes: 6, crown: 8 })('fluid', 172)
  for (let i = 0; i < width; i++) assert.equal(Math.abs(f.data[(width * 32 + i) * stride + 1]), 0)
  for (const xyz of [
    [0, 1, 0],
    [0, -1, 0],
    [1, 0, 0],
  ])
    for (const v of trail(f, xyz)) assert.ok(Math.abs(Math.hypot(...v) - 1) < 1e-12)
  const giant = preset('Wide belts')
  const rare = Array.from({ length: 1000 }, (_, i) => vary(giant, i)).filter((q) => q.jets === 'single')
  assert.ok(rare.length > 0 && rare.length < 100)
  assert.ok(bandScale(69911, 12000000) > 4)
  assert.throws(() => bandScale(69911, 0))
})
test('every profile produces finite grids and loadable Atmos recipes', () => {
  for (const name of Object.keys(worlds)) {
    for (const { field, sites } of experiment(preset(name)).frame()) {
      for (const a of [field.data, field.boundary.data, field.upper?.data])
        if (a) assert.ok(a.every(Number.isFinite))
      for (const s of sites) if (s.recipe) restore(s.recipe)
    }
  }
})
test('field archive contains one shared wind, separate surfaces and upper layers', () => {
  const files = unzipSync(packet(p, pair, reservoir('water')))
  const { sides, grids } = JSON.parse(strFromU8(files['manifest.json']))
  assert.equal(sides[0].wind, sides[1].wind)
  assert.notEqual(sides[0].upper, sides[1].upper)
  assert.equal(Object.keys(grids).length, 5)
  for (const [file, cols] of Object.entries(grids))
    assert.equal(files[file].length, cols.length * width * height * 4)
})

test('a provider can query any unit direction with a stable ID, including the poles', () => {
  const b = pair[1]
  assert.deepEqual(b.parcelAt(152, b.sites[152].xyz), b.sites[152])
  for (const d of [
    [0, 1, 0],
    [0, -1, 0],
    [0.6, 0, 0.8],
  ]) {
    const a = b.parcelAt(200021, d)
    assert.ok(Number.isFinite(a.veil))
    if (a.recipe) restore(a.recipe)
  }
  assert.throws(() => b.parcelAt(2, [1, 1, 1]))
})
test('opposite winds displace the actual crown and spreading preserves integrated extinction', async () => {
  const { cloud } = await import('../../atmos/src/volume.js')
  const shape = (upperMS) => {
    const site = experiment({ ...p, upperMS }).frame()[1].sites[152]
    const { params, seed } = restore(site.recipe)
    const v = cloud(seed, params, 48)
    let mass = 0,
      weight = 0,
      xm = 0
    for (let k = 0; k < v.sigma.length; k++) {
      const w = v.sigma[k]
      mass += w
      if (Math.floor(k / v.n) % v.n < 0.7 * v.n) continue
      weight += w
      xm += w * (v.origin[0] + ((k % v.n) + 0.5) * v.step[0])
    }
    return { crown: xm / weight, extinction: mass * v.step.reduce((a, b) => a * b), top: site.topM, seed }
  }
  const a = shape(-80),
    b = shape(80)
  assert.equal(a.top, b.top)
  assert.equal(a.seed, b.seed)
  assert.ok(b.crown - a.crown > 4000)
  assert.ok(Math.abs(b.extinction / a.extinction - 1) < 0.03)
  const r = pair[1].sites[152].recipe
  assert.throws(() => cloud(r.seed, { ...r.params, outflow: { eastM: NaN } }, 32))
})
