import { stand } from '../src/stand.js'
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

test('gravity changes supporting axes across presets without rescaling tree organs', () => {
  for (const [name, [traits]] of Object.entries(studies)) {
    const p = { ...defaults, ...traits, age: 50, orbit: 90, dieback: 0 }
    const a = grow(42, p)
    const b = grow(42, { ...p, gravity: 2 })
    assert.equal(a.env.gravity, 1)
    assert.equal(b.env.gravity, 2)
    assert.equal(a.env.earthReach, b.env.earthReach)
    assert.equal(a.foliage?.length, b.foliage?.length)
    if (a.mat) {
      assert.equal(a.mat.radius, b.mat.radius)
      assert.ok(b.axes[0].pts[0].distanceTo(b.axes[0].pts[2]) < a.axes[0].pts[0].distanceTo(a.axes[0].pts[2]))
    } else if (a.env.submerged === 1) assert.equal(a.env.reach, b.env.reach)
    else {
      assert.ok(b.env.reach < a.env.reach, name)
      assert.ok(b.env.reach <= b.env.hydraulicLimit)
      const primary = (plant) => plant.axes.find((axis) => !axis.kind && axis.order === 0)
      assert.ok(Math.abs(primary(a).radii[0] - primary(b).radii[0]) < 1e-9, name)
    }
  }
  const p = { ...defaults, ...studies['Open pine'][0] }
  const pine = grow(1729, p)
  assert.ok(pine.crown.height > 25 && pine.crown.height < 40)
  assert.ok(pine.axes.some((a) => a.dead && a.order === 1))
  assert.ok(grow(1729, { ...p, temp: -5, wetness: 10 }).crown.height < 12)
  const giant = grow(42, { ...defaults, ...studies['Giant sequoia'][0], gravity: 3 })
  assert.equal(giant.env.reach, giant.env.hydraulicLimit)
  assert.throws(() => grow(0, { ...p, gravity: 0 }))
  assert.throws(() => grow(0, { ...p, gravity: Infinity }))
})

test('seed 25486 keeps terminal fans on single trunks and mixed neighbors use their own foliage', () => {
  const p = { ...defaults, ...studies['Fan palm'][0] }
  const patch = stand(25486, p, 'Mixed')
  let palms = 0
  for (const m of patch.members) {
    const a = grow(m.seed, m.params, m.site)
    if (a.foliage?.kind !== 'fan') {
      assert.ok(!a.leaves.some((l) => l.fan))
      continue
    }
    palms++
    assert.equal(a.axes.length, 1)
    assert.ok(a.axes[0].radii.at(-1) > 0.68 * a.axes[0].radii[0])
    assert.ok(a.leaves.every((l) => l.parent === 0 && l.node >= a.axes[0].pts.length * 0.8))
    const model = meshPlant(a)
    const fans = model.userData.fronds.filter((f) => !f.dry)
    assert.ok(fans.length >= 20 && fans.length <= 50)
    assert.ok(fans.every((f) => f.petiole <= 1.6 && f.span < 2.45))
    const widths = fans.map((f) => f.span).sort((x, y) => x - y)
    assert.ok(widths[Math.floor(widths.length / 2)] > 1.5)
    assert.ok(model.userData.fronds.some((f) => f.dry))
    dispose(model)
  }
  assert.equal(palms, 5)
  const bare = grow(25486, { ...p, retention: 0, forks: 100, habit: 10 })
  assert.equal(bare.axes.length, 1)
  assert.ok(bare.leaves.every((l) => !l.fan.dry))
})
