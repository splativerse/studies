import test from 'node:test'
import assert from 'node:assert/strict'
import { defaults, studies } from '../src/model.js'
import { stand } from '../src/stand.js'
import { grow } from '../src/grow.js'
import { plantSurfaces } from '../src/surfaces.js'
import { layout } from '../src/array.js'

const params = (name) => ({ ...defaults, ...studies[name][0] })
test('extension sweeps keep the original six choices and can compare all ten', () => {
  const extensions = (n) =>
    layout({ seed: 0, base: defaults, n, axes: ['extension', 'blade'] })
      .cells.slice(0, n)
      .map((c) => c.params.extension)
  const old = ['Upright', 'Rhizome', 'Runner', 'Twining', 'Rock outcrop', 'Tree bark']
  assert.deepEqual(extensions(6), old)
  assert.deepEqual(extensions(10), [...old, 'Basal rosette', 'Pinnate fern', 'Cushion', 'Kelp'])
})
test('special forms retain their own leaf attachments and dimensions across seeds', () => {
  for (const seed of [0, 25486, 4294967295]) {
    const rosette = grow(seed, params('Desert rosette'))
    assert.equal(rosette.axes.length, 1)
    assert.ok(rosette.leaves.length >= 18)
    assert.ok(rosette.leaves.every((l) => l.origin.y < rosette.env.reach * 0.12))
    const fern = grow(seed, params('Pinnate fern'))
    assert.equal(fern.axes[0].kind, 'Rhizome')
    for (const [i, a] of fern.axes.entries()) {
      if (!i) continue
      assert.equal(a.parent, 0)
      const pinnae = fern.leaves.filter((l) => l.parent === i)
      assert.ok(pinnae.length >= 20)
      assert.equal(pinnae[0].node, pinnae[1].node)
      assert.ok(pinnae[0].dir.dot(pinnae[1].dir) < 0)
    }
    const cushion = grow(seed, params('Cushion plant'))
    assert.ok(cushion.crown.radius > cushion.crown.height)
    const kelp = grow(seed, params('Kelp bed'))
    assert.ok(kelp.axes.filter((a) => !a.order).length >= 4)
    assert.ok(kelp.leaves.every((l) => l.len <= 1.15 && l.half < 0.12 * l.len))
    for (const a of kelp.axes.filter((a) => a.order)) assert.equal(a.pts[0], kelp.axes[a.parent].pts[0])
    for (const plant of [rosette, fern, cushion, kelp]) {
      const p = plant.parameters
      const juvenile = grow(seed, { ...p, age: 11 })
      assert.ok(juvenile.crown.height < plant.crown.height)
      assert.ok(juvenile.leaves.every((l) => l.origin === juvenile.axes[l.parent].pts[l.node]))
      assert.equal(grow(seed, { ...p, age: 100 }).leaves.length, 0)
      assert.deepEqual(grow(seed, { ...p }).crown, plant.crown)
    }
  }
})
test('age changes size without moving the other members of a colony', () => {
  for (const name of ['Pinnate fern', 'Desert rosette', 'Kelp bed', 'Cushion plant']) {
    const positions = (age) =>
      stand(25486, { ...params(name), age }, 'Mixed').members.map(({ x, z }) => [x, z])
    assert.deepEqual(positions(50), positions(11))
  }
})
test('mixed cactus stands stay bare, including their surface recipes', () => {
  for (const name of ['Columnar cactus', 'Barrel cactus']) {
    for (const { seed, params: p, site } of stand(25486, params(name), 'Mixed').members) {
      const plant = grow(seed, p, site)
      assert.equal(plant.leaves.length, 0)
      const [stem, spine, floor] = plantSurfaces(p, plant)
      assert.equal(stem.kind, 'skin')
      assert.match(spine.label, /Spine/)
      assert.equal(floor.litter.length, 0)
    }
  }
})
