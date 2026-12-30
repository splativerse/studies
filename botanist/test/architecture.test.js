import test from 'node:test'
import assert from 'node:assert/strict'
import { survey, sites, initial, habitats, forms } from '../src/model.js'
import { stand } from '../../plantae/src/stand.js'
import { grow } from '../../plantae/src/grow.js'
import { defaults, studies } from '../../plantae/src/model.js'

function representatives() {
  const plants = new Map()
  for (const from in sites)
    for (const habitat of habitats) {
      for (const p of survey({ ...initial, from, position: 0, spread: 0, habitat }).plants)
        if (!plants.has(p.id)) plants.set(p.id, p.parameters)
    }
  assert.deepEqual(new Set(plants.keys()), new Set(Object.keys(forms)))
  return plants
}
const plants = representatives()
test('mixed stands preserve the growth strategy of every preset and survey form', () => {
  const presets = Object.entries(studies).map(([name, [traits]]) => [name, { ...defaults, ...traits }])
  for (const [id, p] of [...presets, ...plants]) {
    const group = stand(25486, p, 'Mixed')
    assert.equal(group.members.length, 9)
    for (const [i, { params, seed, site }] of group.members.entries()) {
      assert.equal(params.extension, p.extension, id)
      if (!p.forks && p.foliage !== 'Fan palm') assert.equal(params.forks, 0, id)
      if (!p.blade) assert.equal(params.blade, 0, id)
      if (i % 2 === 0) assert.deepEqual(params, p, id)
      const plant = grow(seed, params, site)
      assert.ok(Number.isFinite(plant.crown.height + plant.crown.radius), id)
      for (const axis of plant.axes)
        if (axis.parent >= 0) assert.equal(axis.pts[0], plant.axes[axis.parent].pts[axis.node], id)
      for (const l of plant.leaves) assert.equal(l.origin, plant.axes[l.parent].pts[l.node], id)
      if (!p.forks && p.blade > 0 && p.blade <= 30 && p.support <= 25) {
        assert.ok(
          plant.axes.every((a) => !a.order),
          id,
        )
        assert.ok(
          plant.leaves.every((l) => l.half <= 0.008),
          id,
        )
      }
      if (['shrub', 'thorn', 'sage', 'heath'].includes(id)) assert.equal(plant.foliage.name, 'Small leaf')
      if (id === 'vine') assert.ok(plant.leaves.every((l) => l.len < 0.2))
      if (id === 'palm') assert.equal(plant.foliage.name, i % 2 ? 'Broadleaf' : 'Fan palm')
    }
  }
})
test('savanna trees spread laterally and cane branches start above the lower culm', () => {
  for (const seed of [0, 1729, 25486, 4294967295]) {
    const tree = grow(seed, plants.get('savanna'))
    assert.equal(tree.axes.filter((a) => a.parent < 0).length, 1)
    assert.ok(tree.crown.radius * 2 > tree.crown.height)
    const cane = grow(seed, plants.get('bamboo'))
    assert.equal(cane.axes[0].kind, 'Rhizome')
    assert.ok(cane.axes.filter((a) => !a.order && !a.kind).length >= 5)
    assert.ok(cane.axes.filter((a) => a.order === 1).every((a) => a.node >= 7))
  }
})
