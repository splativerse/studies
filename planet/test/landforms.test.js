import { readFileSync } from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { tileSource } from '../src/tiles.js'
import { geology } from '../src/geology.js'
import { preset, varyPlanet } from '../src/model.js'
import { locate, direction, pages } from '../src/cube.js'
import { landformDefaults } from '../src/landforms.js'

const p = JSON.parse(readFileSync(new URL('../examples/landforms.json', import.meta.url))).params
const s = tileSource(p)
const address = (up) => {
  const { face, x, z } = locate(up)
  return [face, Math.min(pages - 1, Math.floor(x)), Math.min(pages - 1, Math.floor(z)), 0]
}

test('global vector features retain their IDs across seeks, fresh tile-first builds and all cube charts', () => {
  const local = s.geologicMap(5, 32, 327, 7)
  const map = s.geologicMap()
  assert.ok(local.features.some((f) => f.id === 'vent/60014'))
  const ids = new Map(map.features.map((f) => [f.id, f]))
  assert.equal(ids.size, map.features.length)
  const union = new Set()
  for (let face = 0; face < 6; face++)
    for (const f of s.geologicMap(face, 0, 0, 16).features) {
      assert.equal(ids.get(f.id), f)
      union.add(f.id)
    }
  assert.equal(union.size, ids.size)
  const copy = tileSource({ ...p, longitude: 93, tick: 980 })
  assert.ok(JSON.stringify(copy.geologicMap()) === JSON.stringify(map))
  assert.deepEqual(local, copy.geologicMap(5, 32, 327, 7))
  assert.throws(() => copy.geologicMap(3, 1, 1, 16))
  for (const [list, kind] of [
    [s.vents, 'vent'],
    [s.impacts, 'impact'],
    [s.gorges, 'gorge'],
  ]) {
    assert.ok(list.length > 0)
    for (const f of list) {
      const features = s.geologicMap(...address(f.up)).features
      assert.ok(features.some((a) => a.id === kind + '/' + f.id))
    }
  }
})

test('contours close across chart edges and date line crossings split into local segments', () => {
  const kinds = new Set()
  let splits = 0
  for (const f of s.geologicMap().features) {
    const { type, coordinates } = f.geometry
    const { kind } = f.properties
    kinds.add(kind)
    if (type === 'Point') continue
    const paths = type === 'LineString' ? [coordinates] : coordinates
    if (!['contact', 'gorge'].includes(kind)) assert.deepEqual(paths[0][0], paths.at(-1).at(-1))
    for (let j = 0; j < paths.length; j++) {
      const path = paths[j]
      assert.ok(path.length >= 2)
      if (j > 0) {
        splits++
        const [lon, lat] = paths[j - 1].at(-1)
        assert.equal(Math.abs(lon), 180)
        assert.deepEqual(path[0], [-lon, lat])
      }
      for (let i = 0; i < path.length; i++) {
        const [lon, lat] = path[i]
        assert.ok(Math.abs(lon) <= 180 && Math.abs(lat) <= 90)
        if (i) assert.ok(Math.abs(lon - path[i - 1][0]) <= 180)
      }
    }
  }
  assert.ok(splits > 0)
  assert.deepEqual(
    kinds,
    new Set(['contact', 'uplift', 'collision', 'basin', 'retreat', 'coast', 'gorge', 'vent', 'impact']),
  )
})

test('super uplift targets closing ranges, basin fill and scour have distinct footprints', () => {
  const g = geology(p),
    base = geology({ ...p, ...landformDefaults })
  let high = 0,
    fill = 0,
    loss = 0,
    shelf = 0
  for (let i = 0; i < 16384; i++) {
    const y = 1 - (2 * (i + 0.5)) / 16384,
      r = Math.sqrt(1 - y * y),
      up = [r * Math.sin(i * 2.4), y, r * Math.cos(i * 2.4)]
    const a = g.sample(up),
      b = base.sample(up)
    assert.equal(a.plate, b.plate)
    assert.equal(a.delta, b.delta)
    if (a.convergence <= 0.29) assert.equal(a.orogenM, 0)
    assert.ok(a.fillM >= 0 && a.fillM <= a.subsidenceM)
    high = Math.max(high, a.orogenM)
    fill = Math.max(fill, a.fillM)
    loss = Math.min(loss, a.marginM)
    shelf = Math.max(shelf, a.marginM)
    assert.ok(
      Math.abs(
        a.height -
          b.height -
          a.upliftM -
          a.orogenM +
          a.subsidenceM -
          a.fillM -
          a.marginM -
          a.impactM +
          a.incisionM -
          a.lavaM +
          b.lavaM,
      ) < 1e-7,
    )
  }
  assert.ok(high > 1500 && fill > 500 && loss < -60 && shelf > 10)
  assert.ok(g.gorges.some((c) => g.sample(c.up).incisionM > 500))
})

test('local wear and its seed alter relief without relocating features or changing inherited vertices', () => {
  const dry = { ...preset('Bare rock'), geology: 'volcanic', impactDensity: 65, wearPct: 90 }
  const old = tileSource(dry),
    fresh = tileSource({ ...dry, wearPct: 0 }),
    other = tileSource({ ...dry, featureSeed: 812 })
  for (const key of ['vents', 'impacts']) {
    const sites = (a) => a[key].map((v) => v.up)
    assert.deepEqual(sites(old), sites(fresh))
    assert.deepEqual(sites(old), sites(other))
    assert.ok(old[key].some((v) => old.ground(v.up) !== fresh.ground(v.up)))
    assert.ok(old[key].some((v) => old.ground(v.up) !== other.ground(v.up)))
  }
  const c = old.impacts.find((c) => c.id === 5)
  assert.ok(old.ground(c.up) > 0 && c.peak)
  const [face, x, z] = address(c.up)
  const child = old.surfaceTile(face, x, z)
  const parent = old.surfaceTile(face, x >> 1, z >> 1, 1)
  for (let j = 0; j <= 64; j += 2)
    for (let i = 0; i <= 64; i += 2) {
      const a = j * 65 + i,
        b = (j / 2 + (z % 2) * 32) * 65 + i / 2 + (x % 2) * 32
      assert.equal(child.heightM[a], parent.heightM[b])
      assert.equal(child.changes.impactM[a], parent.changes.impactM[b])
      assert.deepEqual(
        child.materials.subarray(4 * a, 4 * a + 4),
        parent.materials.subarray(4 * b, 4 * b + 4),
      )
    }
  assert.notEqual(fresh.terrainId, old.terrainId)
  assert.notEqual(other.terrainId, old.terrainId)
  assert.deepEqual(varyPlanet(p, 83), varyPlanet(p, 83))
  assert.notEqual(varyPlanet(p, 83).featureSeed, varyPlanet(p, 84).featureSeed)
  assert.throws(() => tileSource({ ...p, wearPct: 101 }))
  assert.throws(() => tileSource({ ...p, featureSeed: -1 }))
})

test('new fields are identical at a rotated edge and old recipes preserve their terrain keys', () => {
  const w = tileSource({ ...p, ...landformDefaults })
  assert.equal(w.terrainId, 'planet-volcanic-v1/27/6371/44/5/coast')
  for (let j = 0; j <= 64; j++) {
    const a = direction(2, 64, j, 64),
      b = direction(0, 64 - j, 0, 64)
    assert.equal(s.ground(a), s.ground(b))
  }
})
