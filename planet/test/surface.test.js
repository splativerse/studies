import test from 'node:test'
import assert from 'node:assert/strict'
import { preset } from '../src/model.js'
import { tileSource } from '../src/tiles.js'
import { storage } from '../src/rivers.js'
import { locate } from '../src/cube.js'
import { geology } from '../src/geology.js'

const p = { ...preset('Snow line'), geology: 'volcanic' }
const source = tileSource(p)
const match = (a, i, b, j) => {
  for (const key of ['heightM', 'depthM', 'basinId']) assert.equal(a[key][i], b[key][j])
  for (let k = 0; k < 4; k++) assert.equal(a.materials[4 * i + k], b.materials[4 * j + k])
}

test('basin storage separates evaporating beds, closed lakes and spillways', () => {
  const heights = [1, 3, 5, 7]
  assert.deepEqual(storage(heights, 9, 0.01, 4), { kind: 'dry', level: 1, excess: 0 })
  assert.deepEqual(storage(heights, 9, 2, 4), { kind: 'lake', level: 5, excess: 0 })
  assert.deepEqual(storage(heights, 9, 7, 4), { kind: 'overflow', level: 9, excess: 3 })
})

test('surface network has connected drainage, terminal basins and shared curves', () => {
  const net = source.surfaceWater()
  assert.equal(source.surfaceWater(), net)
  const { points, area, heights, receiver, channels, bodies } = net
  assert.equal(points.length, 163842)
  assert.deepEqual(new Set(bodies.map((b) => b.kind)), new Set(['dry', 'lake', 'overflow']))
  const sinks = new Set()
  for (const b of bodies) {
    const i = b.bottom
    const hit = net.sample(points[i], heights[i])
    assert.equal(hit.body, b)
    assert.equal(hit.depthM, b.level - b.floor)
    assert.equal(b.kind === 'overflow', b.level === b.spill)
    if (b.kind !== 'overflow') {
      assert.equal(receiver[i], -1)
      sinks.add(i)
    } else assert.ok(receiver[i] >= 0)
  }
  for (let i = 0; i < receiver.length; i++) {
    const j = receiver[i]
    if (j < 0) assert.ok(heights[i] <= 0 || sinks.has(i))
    else assert.ok(area[j] >= area[i])
  }
  assert.ok(channels.length > 1000)
  assert.equal(new Set(channels.map((c) => c.id)).size, channels.length)
  const byId = new Map(channels.map((c) => [c.id, c]))
  let shared = 0
  for (const c of channels) {
    const next = byId.get(receiver[c.id])
    // Two segments on opposite shores of a submerged node are clipped
    // independently. Every junction above the waterline must be exact.
    if (!next || net.sample(points[next.id], heights[next.id])?.depthM > 0) continue
    assert.deepEqual(c.b, next.a)
    shared++
  }
  assert.ok(shared > 1000)
})

test('volcanic cones are plate-bound terrain with a crater and a Lithos footprint', () => {
  const g = geology(p)
  assert.ok(g.vents.some((v) => v.type === 'shield'))
  assert.deepEqual(g.vents, source.vents)
  for (const v of g.vents) {
    const s = g.sample(v.up)
    assert.ok(Math.max(s.convergence, s.rift) >= 0.16)
    assert.notEqual(...v.plates)
    assert.ok(v.radiusM > 0 && s.lavaM > 0)
  }
  const v = g.vents.find((v) => v.id === 60014)
  const [x, y, z] = v.up
  const t = v.radius * v.rim
  const rim = [x * Math.cos(t) + z * Math.sin(t), y, z * Math.cos(t) - x * Math.sin(t)]
  assert.ok(g.sample(rim).lavaM > g.sample(v.up).lavaM)
  const old = tileSource({ ...p, geology: 'plates' })
  assert.ok(source.ground(v.up) > old.ground(v.up) + 100)
  assert.notEqual(old.terrainId, source.terrainId)
  const at = source.sampler(null)
  assert.ok(at(v.up).weights[0] > 225)
  const { points, bodies } = source.surfaceWater()
  assert.ok(at(points[bodies.find((b) => b.kind === 'dry').bottom]).weights[2] > 180)
})

test('inland water, material bytes, elevations and features subdivide and replay across a rotated seam', () => {
  const a = source.surfaceTile(2, 1, 0, 15)
  const b = source.surfaceTile(0, 1, 0, 15)
  const parent = source.surfaceTile(2, 0, 0, 16)
  assert.ok(a.depthM.some((d) => d > 0))
  assert.ok(a.materials.some((v, i) => i % 4 === 3 && v > 0))
  for (let i = 0; i < 65; i++) match(a, i * 65 + 64, b, 64 - i)
  for (let i = 0; i < 65; i += 2)
    for (let j = 0; j < 65; j += 2) match(a, j * 65 + i, parent, (j / 2) * 65 + 32 + i / 2)
  for (let i = 0; i < a.materials.length; i += 4)
    assert.equal(a.materials[i] + a.materials[i + 1] + a.materials[i + 2] + a.materials[i + 3], 255)
  assert.ok(a.channels.some((r) => b.channels.includes(r)))
  const later = source.surfaceTile(2, 1, 0, 15, p.tick + 4 * p.yearDays)
  assert.deepEqual(later.heightM, a.heightM)
  assert.deepEqual(later.depthM, a.depthM)
  assert.ok(later.materials.some((v, i) => v !== a.materials[i]))
  assert.deepEqual(source.surfaceTile(2, 1, 0, 15).materials, a.materials)
  const restart = tileSource({ ...p, longitude: 150 })
  const tile = restart.surfaceTile(5, 32, 327, 7)
  assert.ok(tile.vents.some((v) => v.id === 60014))
  assert.deepEqual(tile, source.surfaceTile(5, 32, 327, 7))
  assert.deepEqual(tile.heightM, source.tile(5, 32, 327, 7).heightM)
  const net = source.surfaceWater()
  const point = net.points[net.bodies.find((b) => b.kind === 'lake').bottom]
  const { face, x, z } = locate(point)
  const address = [face, Math.floor(x), Math.floor(z), 0]
  const lake = source.surfaceTile(...address)
  assert.ok(lake.depthM.some((h) => h > 0))
  assert.deepEqual(restart.surfaceTile(...address), lake)
})

test('a smaller airless body has a different repeatable vent field and no water or ice', () => {
  const settings = { ...preset('Bare rock'), geology: 'volcanic', landSeed: 382, radiusKm: 2575 }
  const other = tileSource(settings)
  assert.equal(other.surfaceWater(), null)
  assert.notDeepEqual(other.vents[0].up, source.vents[0].up)
  const t = other.surfaceTile(4, 0, 0, 16)
  assert.deepEqual(t, tileSource(settings).surfaceTile(4, 0, 0, 16))
  assert.ok(t.materials.every((v, i) => i % 4 !== 3 || v === 0))
  assert.ok(t.depthM.every((h) => h === 0))
  assert.deepEqual(t.channels, [])
  assert.throws(() => other.surfaceTile(6, 0, 0, 16))
  assert.throws(() => other.surfaceTile(0, 0, 0, 16, NaN))
})
