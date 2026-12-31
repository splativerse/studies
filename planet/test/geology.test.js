import test from 'node:test'
import assert from 'node:assert/strict'
import { gridPoint } from '../../atmos/src/flow.js'
import { geology } from '../src/geology.js'
import { experiment, preset } from '../src/model.js'
import { direction, pages } from '../src/cube.js'
import { tileSource } from '../src/tiles.js'
import { plateSites } from '../src/review.js'

const p = { ...preset('Snow line'), geology: 'plates' }
const model = experiment(p)
const { layers } = model.terrain

test('plate motion drives uplands and rifts, with a balanced sediment budget across faces', () => {
  const { graph, sediment } = layers
  const { eroded, deposited, exported, change } = sediment
  assert.ok(deposited > 0 && exported > 0 && Math.abs(eroded - deposited - exported) < eroded * 1e-10)
  assert.ok(change.some((h) => h < 0) && change.some((h) => h > 0))
  let crossings = 0,
    diagonals = 0,
    highest = 0,
    rift = 0
  const { width: n, receiver, areaM2, spillM, heightM, outlet } = graph
  for (let i = 0; i < receiver.length; i++) {
    const j = receiver[i]
    if (j < 0) continue
    assert.ok(spillM[i] >= spillM[j] && areaM2[j] >= areaM2[i] && heightM[outlet[i]] <= 0)
    const face = Math.floor(i / (n * n))
    if (face !== Math.floor(j / (n * n))) crossings++
    else if (Math.abs(i - j) === n + 1 || Math.abs(i - j) === n - 1) diagonals++
    if (i % 73 === 0) {
      const a = layers.sample(direction(face, (i % n) + 0.5, (Math.floor(i / n) % n) + 0.5, n))
      assert.equal(Math.fround(a.rock), heightM[i])
      if (a.convergence > 0.45) highest = Math.max(highest, a.height)
      rift = Math.max(rift, a.rift)
    }
  }
  assert.ok(crossings > 0 && diagonals > 0 && highest > 2000 && rift > 0.35)
})

test('plate weather, ground and save identity agree at the same directions', () => {
  const source = tileSource(p)
  const legacy = tileSource({ ...p, geology: 'orbis' })
  assert.notEqual(legacy.terrainId, source.terrainId)
  assert.throws(() => tileSource(p, { terrainId: legacy.terrainId, id: 'obsolete' }))
  assert.throws(() => experiment({ ...p, geology: 'typo' }))
  const { wet, heightKm } = model.terrain
  const field = model.frame(64)[1].field
  assert.equal(field.terrain, model.terrain)
  for (let i = 0; i < wet.length; i += 11) {
    const [x, y, z] = gridPoint(i)
    const land = source.ground([z, y, x])
    assert.equal(land <= 0, !!wet[i])
    const w = field.boundary.sample(x, y, z, {})
    assert.ok(Math.abs(w.wet - wet[i]) < 1e-5)
    assert.ok(Math.abs(w.heightKm - heightKm[i]) < 1e-5)
  }
})

test('rotated edges, parent samples and seek agree after erosion', () => {
  const source = tileSource(p)
  const { z } = plateSites.seam
  const edge = source.tile(2, pages - 1, z, 0, null)
  const east = source.tile(0, pages - 1 - z, 0, 0, null)
  const parent = source.tile(2, pages / 2 - 1, z / 2, 1, null)
  for (let j = 0; j <= 64; j++) {
    assert.equal(edge.heightM[j * 65 + 64], east.heightM[64 - j])
    if (j % 2 === 0) assert.equal(edge.heightM[j * 65 + 64], parent.heightM[(j / 2) * 65 + 64])
  }
  const replay = tileSource({ ...p, tick: 1234567, seed: 123 })
  assert.equal(source.terrainId, replay.terrainId)
  assert.deepEqual(edge.heightM, replay.tile(2, pages - 1, z, 0, null).heightM)
})

test('other seeds, radii and extreme water budgets retain deterministic ground', () => {
  const q = { ...p, radiusKm: 2575, landSeed: 382, coverage: 68 }
  const a = geology(q),
    b = geology(q)
  const dry = geology({ ...q, medium: 'none' }),
    ocean = geology({ ...q, coverage: 100 })
  assert.equal(dry.graph, null)
  assert.equal(ocean.graph, null)
  let sea = 0
  const count = 2048
  for (let i = 0; i < count; i++) {
    const y = 1 - ((i + 0.5) * 2) / count,
      r = Math.sqrt(1 - y * y),
      v = [r * Math.sin(i * 2.4), y, r * Math.cos(i * 2.4)]
    assert.equal(a.sample(v).height, b.sample(v).height)
    assert.ok(dry.sample(v).height > 0 && ocean.sample(v).height < 0)
    if (a.sample(v).height <= 0) sea++
  }
  assert.ok(Math.abs(sea / count - 0.68) < 0.035)
})
