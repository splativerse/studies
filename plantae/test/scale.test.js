import test from 'node:test'
import assert from 'node:assert/strict'
import { defaults, studies } from '../src/model.js'
import { grow } from '../src/grow.js'
import { meshPlant, dispose } from '../src/mesh.js'

test('woody organ sizes stay bounded as a birch or oak grows taller', () => {
  for (const stature of [6, 18, 50]) {
    const p = { ...defaults, ...studies['Seasons & tilt'][0], stature, age: 50, orbit: 90, foliage: 'Birch' }
    const tree = grow(1729, p)
    assert.ok(tree.leaves.length > 10)
    assert.ok(tree.leaves.every((l) => l.len > 0.025 && l.len < 0.075))
    const oak = grow(1729, { ...p, foliage: 'Oak', reproduction: 'Nuts' })
    assert.ok(oak.organs.length)
    assert.ok(oak.organs.every((o) => o.size * 1.01 >= 0.02 && o.size * 1.01 <= 0.035))
  }
})
test('lichen branches grow from both host-conforming sheets at both resolutions', () => {
  for (const extension of ['Tree bark', 'Rock outcrop']) {
    const p = { ...defaults, ...studies['Lichen mat'][0], extension, age: 50 }
    const mat = grow(42, p)
    assert.ok(mat.axes.length)
    assert.ok(grow(42, { ...p, age: 10 }).mat.radius < mat.mat.radius)
    assert.equal(grow(42, { ...p, habit: 0 }).axes.length, 0)
    assert.deepEqual(mat.mat, grow(42, p).mat)
    for (const preview of [true, false]) {
      const g = meshPlant(mat, preview)
      assert.ok(g.getObjectByName('Substrate'))
      const pos = g.getObjectByName('Thallus').geometry.attributes.position
      const nodes = new Set()
      for (let i = 0; i < pos.count; i++) nodes.add([pos.getX(i), pos.getY(i), pos.getZ(i)].join())
      for (const a of mat.axes.filter((a) => a.parent < 0))
        assert.ok(nodes.has(a.pts[0].toArray().map(Math.fround).join()))
      dispose(g)
    }
  }
})
