import test from 'node:test'
import assert from 'node:assert/strict'
import { unzipSync, strFromU8 } from 'three/addons/libs/fflate.module.js'
import { width, height, stride } from '../../atmos/src/flow.js'
import { atlas } from '../../hydros/src/model.js'
import { tank } from '../../hydros/src/transport.js'
import { experiment, preset } from '../src/model.js'
import { packet } from '../src/packet.js'
import { waveField, waveChannels } from '../src/waves.js'
import { channels } from '../src/ventus.js'

const params = { ...preset('Mixed coast'), left: 'mixed', shelter: 100, layer: 'waves' }
const run = experiment(params)
const pair = run.frame(64)
const [a, b] = pair

test('shelter removes wind sea while preserving incoming swell, weather and Hydros identity', () => {
  const xyz = b.sites[152].xyz
  const exposed = a.field.waves.sample(...xyz),
    quiet = b.field.waves.sample(...xyz)
  assert.deepEqual(a.sites, b.sites)
  assert.equal(quiet.windSeaJm2, 0)
  assert.ok(exposed.windSeaJm2 > 200 && exposed.hsM > quiet.hsM)
  assert.ok(Math.abs(quiet.swellJm2 - 331.258) < 0.01)
  assert.equal(exposed.swellJm2, quiet.swellJm2)
  for (const side of pair) {
    const { waves } = side.field
    const r = waves.recipe(side.parcelAt(152, xyz))
    atlas(r)
    assert.equal(r.seed, 608560534)
    const budget = tank(r.base, r.seed).advance(0)
    assert.ok(budget.incoming > 0 && budget.outgoing > 0 && Math.abs(budget.residual) < 1e-6)
    assert.equal(budget.wind === 0, side === b)
  }
  const shallow = waveField(b.field, [], { ...params, shelter: 0, waveDepth: 1 })
  const sample = shallow.sample(...xyz)
  assert.ok(sample.hsM <= 0.65001)
  assert.equal(sample.swellJm2, 0)
})

test('a distant pulse in a calm sea travels east across the meridian until land or ice blocks it', () => {
  const count = width * height,
    n = channels.length
  const ground = new Float32Array(count * n),
    wind = new Float32Array(count * stride)
  for (let i = 0; i < count; i++) ground[i * n] = 1
  // One remote storm, three grid intervals west of the receiver, 36 h ago.
  wind[(width * 32 + 125) * stride + 2] = 30
  const field = {
    medium: 'water',
    settings: { radiusKm: 6371 },
    data: new Float32Array(count * stride),
    boundary: { data: ground },
  }
  const probe = () => waveField(field, [null, null, null, null, null, wind], {}).sample(1, 0, 0)
  const open = probe()
  assert.equal(open.windSeaJm2, 0)
  assert.ok(open.swellJm2 > 0 && open.fluxZWm > 0)
  for (const ice of [0, 1]) {
    for (let row = 0; row < height; row++) {
      const g = (row * width + 126) * n
      ground[g] = ice
      ground[g + 1] = ice
    }
    assert.equal(probe().swellJm2, 0)
  }
})

test('fractional seek, large jumps, poles and reverse query order reproduce wave fields', () => {
  const q = { ...preset('Open ocean'), seed: 410, radiusKm: 3400 }
  const world = experiment(q)
  const original = world.frame(63.75)[1].field.waves
  const later = world.frame(1000001)[1].field.waves
  assert.notDeepEqual(later.data, original.data)
  assert.deepEqual(original.data, world.frame(63.75)[1].field.waves.data)
  assert.deepEqual(original.data, experiment(q).frame(63.75)[1].field.waves.data)
  for (const y of [1, -1]) {
    const s = original.sample(0, y, 0)
    assert.ok(Object.values(s).every(Number.isFinite))
    assert.equal(Math.abs(s.fluxYWm), 0)
  }
  assert.ok(Math.abs(original.sample(1, 0, 1e-10).hsM - original.sample(1, 0, -1e-10).hsM) < 1e-6)
})

test('ice, dry land, airless rock, giant decks and methane have distinct responses', () => {
  for (const name of ['Bare rock', 'Wide belts', 'Dry plateau']) {
    for (const side of experiment(preset(name)).frame()) assert.equal(side.field.waves, undefined)
  }
  const [ocean, ice] = experiment(preset('Pack ice')).frame()
  const wet = ocean.sites.find((s) => s.local.wet === 1 && ocean.field.waves.sample(...s.xyz).hsM > 0.1)
  assert.equal(ice.field.waves.sample(...wet.xyz).hsM, 0)
  assert.equal(ocean.field.waves.recipe(ocean.sites.find((s) => s.local.wet === 0)), null)
  const lake = experiment(preset('Methane lakes')).frame()[1]
  const recipe = lake.field.waves.recipe(lake.sites.find((s) => s.local.wet === 1))
  atlas(recipe)
  assert.equal(recipe.base.fluid, 'methane')
  assert.equal(recipe.base.gravity, 1.352)
  assert.ok(lake.field.waves.air > ocean.field.waves.air)
})

test('wave view adds independent, labelled energy grids to the v1 field archive', () => {
  const files = unzipSync(packet(params, pair, run.source))
  const { sides, grids } = JSON.parse(strFromU8(files['manifest.json']))
  assert.equal(sides[0].wind, sides[1].wind)
  assert.notEqual(sides[0].waves, sides[1].waves)
  for (const side of sides) {
    assert.deepEqual(grids[side.waves], waveChannels)
    assert.equal(files[side.waves].length, width * height * waveChannels.length * 4)
    assert.equal(side.waveModel.shelterPct, side.side === 'left' ? 0 : 100)
  }
})
