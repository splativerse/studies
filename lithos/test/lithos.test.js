import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { defaults, worlds, origins, derive, grade, studies, validate } from '../src/model.js'
import { specimen, deposit, measure } from '../src/rock.js'
import { atlas, recipe, restore } from '../src/atlas.js'

const mesh = (p, seed = 1729, level = 3) => specimen(seed, { ...defaults, ...p }, level)
const coords = (m) => m.geometry.attributes.position.array

test('identical recipes replay and the full unsigned seed range works', () => {
  for (const seed of [0, 1729, 4294967295]) {
    const m = mesh({}, seed)
    const saved = restore(JSON.parse(JSON.stringify(m.userData)))
    assert.deepEqual(m.geometry.attributes, specimen(saved.seed, saved.base, 3).geometry.attributes)
  }
  assert.notDeepEqual(coords(mesh({}, 0)), coords(mesh({}, 1)))
  for (const bad of [-1, 1.5, Infinity, 4294967296]) assert.throws(() => validate(bad, defaults))
  assert.throws(() => mesh({ world: 'Unknown' }))
  assert.throws(() => restore({ tool: 'Other', version: 1, params: defaults }))
})
test('millimetres are converted to metres, grounded and sized across sediment boundaries', () => {
  const cases = [
    [0.0625, 'Sand'],
    [2, 'Granule'],
    [4, 'Pebble'],
    [64, 'Cobble'],
    [256, 'Boulder'],
    [64000, 'Boulder'],
  ]
  for (const [size, type] of cases) {
    const g = mesh({ size }).geometry,
      b = g.boundingBox
    assert.equal(grade(size), type)
    assert.ok(Math.abs(b.min.y) < 1e-9)
    assert.ok(Math.abs((Math.max(...b.getSize(new Vector3()).toArray()) * 1000) / size - 1) < 1e-6)
    assert.ok(measure(g).volume > 0)
  }
})
test('every detail level is a single closed, consistently wound sphere topology', () => {
  for (let level = 1; level <= 6; level++) {
    const g = mesh({ world: 'Comet', exposure: 100 }, 7, level).geometry
    const edges = new Set(),
      index = g.index.array
    const n = g.attributes.position.count
    assert.equal(n, 10 * 4 ** level + 2)
    assert.equal(index.length, 60 * 4 ** level)
    for (let i = 0; i < index.length; i += 3) {
      for (let j = 0; j < 3; j++) {
        const a = index[i + j],
          b = index[i + ((j + 1) % 3)]
        assert.ok(a < n && a !== b)
        assert.ok(!edges.has(a * n + b))
        if (!edges.delete(b * n + a)) edges.add(a * n + b)
      }
    }
    assert.equal(edges.size, 0)
  }
})
test('all studies, sites and origins have finite surfaces with plausible area and positive volume', () => {
  const samples = [
    ...Object.values(studies).map(([p]) => p),
    ...Object.keys(worlds).map((world) => ({ world })),
    ...Object.keys(origins).map((origin) => ({ origin })),
  ]
  for (const p of samples) {
    const g = mesh(p).geometry
    for (const a of Object.values(g.attributes)) assert.ok(a.array.every(Number.isFinite))
    const m = measure(g)
    assert.ok(m.area > 0 && m.volume > 0 && m.sphericity > 0 && m.sphericity <= 1)
  }
})
test('local composition and process responses differ, and vacuum suppresses wind', () => {
  for (const world of ['Titan', 'Pluto', 'Europa'])
    assert.equal(derive({ ...defaults, world }).material, 'Water ice')
  assert.equal(derive({ ...defaults, world: 'Titan dunes' }).material, 'Organic')
  for (const world of ['Moon', 'Mercury', 'Bennu', 'Comet']) {
    assert.deepEqual(coords(mesh({ world, wind: 100 })), coords(mesh({ world, wind: 0 })))
  }
  const a = mesh({ exposure: 0, world: 'Earth river' }),
    b = mesh({ exposure: 100, world: 'Earth river' })
  assert.ok(measure(b.geometry).sphericity > measure(a.geometry).sphericity)
  assert.notDeepEqual(coords(mesh({ world: 'Europa' })), coords(mesh({ world: 'Pluto' })))
  const fresh = mesh({ exposure: 0, origin: 'Slow cooling' })
  for (const origin of Object.keys(origins).slice(1))
    assert.notDeepEqual(coords(mesh({ exposure: 0, origin })), coords(fresh), origin)
})
test('surveys, 2D, 3D, 6D and 8D pack every combination exactly once', () => {
  const dims = ['world', 'exposure', 'form', 'bedding', 'material', 'joints', 'wind', 'stress']
  for (const [d, n, survey] of [
    [2, 4, true],
    [2, 8, false],
    [3, 3, false],
    [3, 4, false],
    [6, 3, false],
    [8, 2, false],
  ]) {
    const state = { axes: dims.slice(0, d), n, survey, seed: 0, base: defaults }
    const data = recipe(state)
    const { panels, rows } = atlas(restore(JSON.parse(JSON.stringify(data))))
    assert.deepEqual(rows, data.rows)
    const expected = survey ? Object.keys(worlds).length * n : n ** d
    assert.equal(
      new Set(
        rows
          .flat()
          .filter(Boolean)
          .map((p) => JSON.stringify(p)),
      ).size,
      expected,
    )
    for (const c of panels.flat().filter(Boolean)) assert.equal(c.params, rows[c.row][c.col])
  }
})
test('deposit keeps the central sample and separates every footprint', () => {
  const group = deposit(1729, defaults, 50)
  assert.equal(group.children.length, 45)
  assert.deepEqual(coords(group.children[0]), coords(mesh({}, 1729, 6)))
  const radii = group.children.map((m) => {
    const b = m.geometry.boundingBox.getSize(new Vector3())
    return Math.hypot(b.x, b.z) / 2
  })
  for (const [i, a] of group.children.entries())
    for (let j = 0; j < i; j++)
      assert.ok(a.position.distanceTo(group.children[j].position) >= radii[i] + radii[j])
})

test('gap fill preserves primary stones and respects all footprints, seeds and material shares', () => {
  const p = { ...defaults, size: 84, exposure: 93 }
  const a = deposit(17, p, 40, 0, 'Basalt', 35)
  const b = deposit(17, p, 40, 92, 'Basalt', 35)
  assert.ok(b.children.length > 180)
  assert.deepEqual(
    b.children.slice(0, 45).map((m) => m.position),
    a.children.map((m) => m.position),
  )
  assert.ok(b.children.some((m) => m.userData.params.material === 'Basalt'))
  const replay = deposit(17, p, 40, 92, 'Basalt', 35)
  assert.deepEqual(
    b.children.map((m) => m.userData),
    replay.children.map((m) => m.userData),
  )
  assert.deepEqual(
    b.children.map((m) => m.position),
    replay.children.map((m) => m.position),
  )
  const radii = b.children.map((m) => {
    const { x, z } = m.geometry.boundingBox.getSize(new Vector3())
    return Math.hypot(x, z) / 2
  })
  for (const [i, m] of b.children.entries())
    for (let j = 0; j < i; j++)
      assert.ok(m.position.distanceTo(b.children[j].position) >= radii[i] + radii[j])
  assert.throws(() => restore({ ...b.userData, fill: Infinity }))
  assert.throws(() => restore({ ...b.userData, secondary: 'Unknown' }))
})

test('edge rounding and cleavage act independently and earlier recipes restore at the local defaults', () => {
  const p = {
    ...defaults,
    material: 'Sandstone',
    world: 'Earth desert',
    form: 45,
    bedding: 97,
    cleavage: 85,
    roundness: 0,
  }
  const soft = { ...p, roundness: 100 }
  assert.equal(derive(p).rounding, 0)
  assert.equal(derive(soft).rounding, 1)
  assert.equal(derive({ ...p, cleavage: 0 }).plates, 'none')
  assert.equal(derive(p).plates, 'ledges')
  assert.notDeepEqual(coords(mesh(p)), coords(mesh({ ...p, cleavage: 0 })))
  assert.ok(measure(mesh(p).geometry).sphericity < measure(mesh(soft).geometry).sphericity)
  const { cleavage, roundness, ...legacy } = p
  assert.deepEqual(restore({ tool: 'Lithos', version: 1, seed: 1, params: legacy }).base, {
    ...legacy,
    cleavage: 50,
    roundness: 50,
  })
})
