import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Matrix4 } from 'three'
import { grow } from '../src/grow.js'
import { stand } from '../src/stand.js'
import { defaults, studies } from '../src/model.js'
import { grassPatch, addGrass, prairieGrass } from '../src/prairie.js'
import { plantBed } from '../src/surfaces.js'
import { dispose } from '../src/mesh.js'

test('buffalograss fills a mixed stand without scaling individual plants', () => {
  const seed = 263056
  const p = {
    ...defaults,
    ...studies['Prairie grass'][0],
    extension: 'Runner',
    stature: 0.1741,
    habit: 15,
    spread: 89,
    blade: 13,
    wetness: 30,
    light: 664,
    temp: 15.2161,
    pressure: 93.5008,
  }
  const { members, side } = stand(seed, p, 'Mixed')
  const plants = members.map((m) => grow(m.seed, m.params, m.site))
  const sources = members.map(({ x, z }, index) => ({
    index,
    x,
    z,
    reach: plants[index].env.reach,
    water: plants[index].env.water,
  }))
  assert.ok(plants.every((g) => prairieGrass(g.parameters, g.env)))
  const at = (n) => grassPatch(seed, side, sources, n)
  const full = at(100)
  assert.ok(full.length > 100 && full.length <= 784)
  assert.deepEqual(at(0), [])
  assert.deepEqual(at(100), full)
  const dense = new Set(at(150).map((p) => JSON.stringify(p)))
  assert.ok(dense.size > full.length && full.every((p) => dense.has(JSON.stringify(p))))
  assert.notDeepEqual(grassPatch(0, side, sources), full)
  const bed = plantBed(plants.map((plant) => ({ plant })))
  assert.ok(bed.litter.every((l) => l.twig === 0 && l.length < 0.05 && l.width < 0.03))
  const group = new Group()
  addGrass(group, plants, full)
  const blades = group.children.filter((o) => o.name === 'Blades')
  assert.equal(
    blades.reduce((n, o) => n + o.count, 0),
    full.length,
  )
  assert.ok(blades.length <= members.length)
  const matrix = new Matrix4()
  for (const mesh of blades) {
    assert.ok(mesh.isInstancedMesh)
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix)
      assert.ok(Math.abs(matrix.determinant() - 1) < 1e-6)
    }
  }
  dispose(group)
})

test('mature seed heads attach at shoot tips and repeat with their parent grass', () => {
  const p = { ...defaults, ...studies['Prairie grass'][0], reproduction: 'Seed heads' }
  const mature = grow(42, p)
  assert.equal(grow(42, { ...p, age: 10 }).organs.length, 0)
  assert.ok(mature.organs.length > 1 && mature.organs.length < mature.axes.length)
  assert.deepEqual(mature.organs, grow(42, p).organs)
  for (const head of mature.organs) {
    assert.equal(head.type, 'Seed heads')
    assert.deepEqual(head.origin, mature.axes[head.parent].pts.at(-1))
    assert.ok(head.size > 0 && head.size <= 0.32)
  }
  const group = new Group()
  addGrass(group, [mature], [{ source: 0, x: 0, z: 0, turn: 0 }])
  const spikes = group.getObjectByName('Reproductive organs')
  assert.ok(spikes.isInstancedMesh && spikes.geometry.index.count > 0)
  assert.ok(spikes.geometry.attributes.position.array.every(Number.isFinite))
  dispose(group)
})
