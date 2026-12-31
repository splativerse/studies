import test from 'node:test'
import assert from 'node:assert/strict'
import { labPreset } from '../src/catalogue.js'
import { worlds, experiment } from '../src/model.js'
import { landmarks } from '../src/landmarks.js'
import { tileSource } from '../src/tiles.js'
import { render } from '../src/render.js'
import { exposedLand, landClimate } from '../src/terrain-color.js'
import { direction } from '../src/cube.js'
import { review, windowFor, plateSites } from '../src/review.js'

test('Mixed coast loses green on cold land while warm lowlands and sea ice keep their colours', () => {
  const { field } = experiment(labPreset('Mixed coast')).frame()[1]
  const warm = { ...field, settings: { ...field.settings, temperature: 38 } }
  function centre(f, lon, lat) {
    const size = 33
    const offset = 2 * (size * size - 1)
    return render(f, size, lon, 'surface', lat).slice(offset, offset + 3)
  }
  const [r, g, b] = centre(field, -46, -80)
  assert.ok(r >= g && g >= b && r - b < 12)
  const green = ([r, g, b]) => g > Math.max(r, b) + 10
  assert.ok(green(centre(warm, -46, -80)))
  assert.ok(green(centre(field, -170, 0)))
  assert.deepEqual(centre(field, -170, 0), centre(warm, -170, 0))
  assert.deepEqual(centre(field, 0, -90), centre(warm, 0, -90))
})

test('exposed rock follows climate and altitude in either hemisphere on water worlds', () => {
  const green = [48, 96, 56]
  const polar = exposedLand(green, 21, 1, 0)
  assert.deepEqual(exposedLand(green, 21, -1, 0), polar)
  assert.deepEqual(exposedLand(green, 21, 0, 5000), polar)
  assert.deepEqual(exposedLand(green, 21, 0, 0), green)
  for (const medium of ['methane', 'none', 'jovian']) {
    const climate = landClimate({ medium, settings: { temperature: 0, pressure: 1000 } })
    assert.deepEqual(exposedLand(green, climate, 1, 0), green)
  }
})

test('all solid catalogue entries have refinable ground, giants retain pressure decks', () => {
  for (const name of Object.keys(worlds)) {
    const p = labPreset(name)
    const solid = ['water', 'methane', 'none'].includes(p.medium)
    assert.equal(p.detailPct > 0, solid, name)
    if (solid) assert.notEqual(p.geology, 'orbis')
    else {
      const field = experiment(p).frame()[1].field
      assert.equal(field.terrain, null)
      const a = render(field, 64, 0, 'cloud', 0, 32)
      assert.deepEqual(a, render(field, 64, 0, 'cloud', 0, 32))
      const smooth = { ...field, belts: { ...field.belts, filaments: () => 0 } }
      assert.notDeepEqual(a, render(smooth, 64, 0, 'cloud', 0, 32))
    }
  }
})
test('local detail leaves the windward boundary and seeded cloud decisions intact', () => {
  const p = labPreset('Rain shadow')
  const base = experiment({ ...p, detailPct: 0 })
  const detailed = experiment(p)
  assert.deepEqual(detailed.terrain.heightKm, base.terrain.heightKm)
  assert.deepEqual(detailed.terrain.wet, base.terrain.wet)
  const clouds = (m) => m.frame()[1].sites.map((s) => [s.id, s.kind, s.local.riseKm, s.local.fetch])
  assert.deepEqual(clouds(detailed), clouds(base))
  const lower = experiment({ ...p, superUpliftPct: 0 })
  const parcel = (model) => model.frame(71)[1].sites[163]
  assert.equal(parcel(lower).kind, 'Clear air')
  assert.equal(parcel(detailed).kind, 'Shallow layer')
  assert.ok(parcel(detailed).local.riseKm > parcel(lower).local.riseKm)
  const source = tileSource(p)
  const anchor = landmarks(source).coast
  const view = windowFor(anchor, anchor.level)
  const tile = review(source, view)
  assert.ok(tile.wet > 0 && tile.wet < 1)
  assert.equal(tile.parentError, 0)
  assert.equal(tile.edgeError, 0)
  const up = view.position(0.5, 0.5)
  const fine = detailed.terrain.layers.sample(up)
  assert.equal(source.ground(up), Math.fround(fine.height))
  assert.ok(Math.abs(fine.detailM) > 0.001)
  assert.equal(fine.detailM, fine.height - base.terrain.layers.sample(up).height)
  assert.notEqual(source.terrainId, tileSource({ ...p, detailPct: 0 }).terrainId)
})
test('remixed heights replay across a rotated cube edge and stay dry or submerged at the extremes', () => {
  for (const name of ['Bare rock', 'Open ocean']) {
    const p = { ...labPreset(name), landSeed: 81, radiusKm: 3100 }
    const source = tileSource(p)
    const changed = tileSource({ ...p, humidity: 1, tick: 139 })
    assert.equal(source.terrainId, changed.terrainId)
    for (let i = 0; i <= 64; i++) {
      const up = direction(2, 64, i, 64)
      const a = source.ground(up)
      assert.equal(a, changed.ground(up))
      assert.equal(a <= 0, name === 'Open ocean')
    }
    const tiles = review(source, windowFor(plateSites.seam, 5))
    assert.equal(tiles.edgeError, 0)
    assert.equal(tiles.parentError, 0)
  }
})
