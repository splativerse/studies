import test from 'node:test'
import assert from 'node:assert/strict'
import { initial, survey } from '../src/model.js'
import { collection } from '../src/surfaces.js'
import { compatible } from '../src/space.js'
import { groundMask } from '../../materials/ground.js'
import { grow } from '../../plantae/src/grow.js'
import { dispose, instancePlant, meshPlant } from '../../plantae/src/mesh.js'

const stand = (from, habitat, density = 100) => {
  const result = survey({ ...initial, from, habitat, position: 0, spread: 0, density, grassDensity: density })
  const [bed] = collection(result)
  return { result, bed, layout: bed.layout }
}

test('spacing protects bases in every layer and shares canopy space according to shade tolerance', () => {
  const tree = { x: 0, z: 0, height: 12, claim: 3, radius: 5, r: 0.4 }
  const fern = { x: 0.8, z: 0, height: 0.5, claim: 0.28, radius: 0.4, r: 0.06, shade: true }
  for (const [plant, ok] of [
    [fern, true],
    [{ ...fern, x: 0.45 }, false],
    [{ ...fern, shade: false }, false],
    [{ ...fern, shade: false, x: 3 }, true],
    [{ ...tree, height: 7, x: 5 }, false],
    [{ ...tree, height: 7, x: 6.1 }, true],
    [{ x: 1, z: 0, r: 0.7 }, false],
  ]) {
    assert.equal(compatible(plant, tree), ok)
    assert.equal(compatible(tree, plant), ok)
  }
})

test('density adds a reproducible sequence while preserving the survey, stones and original plants', () => {
  assert.equal(survey(initial).settings.density, 100)
  for (const density of [-1, 151, 1.5]) assert.throws(() => survey({ ...initial, density }), /stand density/)
  for (const [climate, community] of [
    ['Cfb', 'Woodland'],
    ['Cfb', 'Wet meadow'],
    ['Cfb', 'Shrubland'],
    ['BWh', 'Reference'],
    ['BSk', 'Grassland'],
  ]) {
    const { result, layout } = stand(climate, community, 150)
    const all = layout.grass ?? layout.recruits
    assert.ok(all.length > 0)
    let last = -1
    for (const density of [0, 50, 100, 150]) {
      const sample = stand(climate, community, density)
      assert.deepEqual(sample.result.plots, result.plots)
      assert.deepEqual(sample.layout.rocks, layout.rocks)
      assert.deepEqual(sample.layout.roots, layout.roots)
      const extra = sample.layout.grass ?? sample.layout.recruits
      assert.ok(extra.length > last)
      assert.deepEqual(extra, all.slice(0, extra.length))
      if (!density) assert.equal(extra.length, 0)
      last = extra.length
    }
    assert.deepEqual(collection(survey(JSON.parse(JSON.stringify(result.settings))))[0].layout, layout)
  }
})

test('every plant reserves its own site, including grass repeats, with local substrate and shore constraints', () => {
  for (const [climate, community] of [
    ['Af', 'Palm grove'],
    ['Cfb', 'Woodland'],
    ['Cfb', 'Wet meadow'],
    ['BSk', 'Grassland'],
    ['ET', 'Reference'],
    ['EF', 'Reference'],
    ['Dfc', 'Reference'],
    ['Aw', 'Reference'],
  ]) {
    const { bed, layout, result } = stand(climate, community, 150)
    const { roots, rocks, side, seed } = layout
    const { worldAt } = groundMask(bed, seed)
    const seen = [...rocks]
    const extra = (layout.grass ?? layout.recruits).map((p) => {
      const parent = roots[p.source]
      assert.ok(parent)
      assert.ok(!['Tree bark', 'Twining'].includes(result.plots[parent.plot].plant.parameters.extension))
      return { ...parent, ...p }
    })
    for (const plant of [...roots, ...extra]) {
      assert.ok(plant.r > 0 && plant.claim >= plant.r && plant.height > 0)
      assert.ok(Math.max(Math.abs(plant.x), Math.abs(plant.z)) < side / 2)
      if (community === 'Palm grove') assert.ok(plant.z < side * 0.2)
      const patch = worldAt(plant.x, plant.z)
      assert.ok(!patch.ice)
      if (climate === 'EF') assert.ok(patch.outcrop)
      if (!plant.attachment) assert.ok(!['gravel', 'stone'].includes(patch.kind))
      for (const other of seen) {
        const distance = Math.hypot(plant.x - other.x, plant.z - other.z)
        assert.ok(distance > plant.r + other.r)
        if (
          other.claim &&
          Math.min(other.height, plant.height) >= 0.45 * Math.max(other.height, plant.height)
        )
          assert.ok(distance > plant.claim + other.claim)
        assert.ok(compatible(plant, other))
      }
      seen.push(plant)
    }
  }
})

test('repeated trees retain shoot transforms and pigments inside the placement transform', () => {
  const { layout, result } = stand('Cfb', 'Woodland')
  const source = layout.roots.find((r) => r.id === 'fir')
  const p = result.plots[source.plot].plant
  const proto = meshPlant(grow(p.seed, p.parameters), true)
  const instances = instancePlant(proto, [
    { x: 0, z: 0, turn: 0 },
    { x: 2, y: 1, z: 4, turn: Math.PI / 2 },
  ])
  const i = proto.children.findIndex((c) => c.isInstancedMesh)
  assert.ok(i >= 0)
  const part = proto.children[i],
    copy = instances.children[i]
  assert.equal(copy.count, part.count * 2)
  const m = part.instanceMatrix.array,
    n = copy.instanceMatrix.array
  assert.deepEqual(n.slice(0, m.length), m)
  assert.deepEqual(copy.instanceColor.array.slice(part.count * 3), part.instanceColor.array)
  for (const [index, want] of [
    [12, 2 + m[14]],
    [13, 1 + m[13]],
    [14, 4 - m[12]],
  ])
    assert.ok(Math.abs(n[m.length + index] - want) < 1e-5)
  dispose(instances)
})
