// Fixed interchange test for the native Plantae stand exporter and Ray.
// This is diagnostic JSON. All geometry is in the founder's local frame.
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { grow } from '../src/grow.js'
import { meshPlant } from '../src/mesh.js'
import { grassPatch } from '../src/prairie.js'
import { stand } from '../src/stand.js'
import { recipe } from './study.mjs'

const { p, s, seed } = recipe({
  preset: 'Prairie grass',
  seed: 42,
  set: ['mode=Stand', 'reproduction=Seed heads', 'grassDensity=70'],
})
const { members, side } = stand(seed, p, s.mode, s.shelter)
const sources = [],
  poses = []
const shapes = members.map(({ x, z, params, seed, site }, index) => {
  const plant = grow(seed, params, site)
  const id = 'prairie-42/shape/' + index
  sources.push({ index, x, z, reach: plant.env.reach, water: plant.env.water })
  poses.push({ id: 'prairie-42/root/' + index, shape: id, x, z, turn: 0 })
  const geometry = meshPlant(plant).children.map(({ name, geometry: g }) => ({
    name,
    xyz: Array.from(g.attributes.position.array),
    rgb: Array.from(g.attributes.color.array),
    indices: Array.from(g.index.array),
  }))
  const blades = plant.leaves.map(
    ({ origin, dir, side, len, half, bend, twist, color, parent, node }, i) => ({
      id: id + '/blade/' + i,
      parent,
      node,
      origin: origin.toArray(),
      dir: dir.toArray(),
      side: side.toArray(),
      len,
      half,
      bend,
      twist,
      linearRGB: color.toArray(),
      firstTriangle: i * 20,
      triangleCount: 20,
    }),
  )
  const heads = plant.organs.map(({ origin, dir, parent, node, size, turn }, i) => ({
    id: id + '/head/' + i,
    parent,
    node,
    origin: origin.toArray(),
    dir: dir.toArray(),
    size,
    turn,
  }))
  assert.equal(geometry.find((m) => m.name === 'Blades').indices.length, 60 * blades.length)
  return { id, seed, blades, heads, geometry }
})
for (const [i, { source, x, z, turn }] of grassPatch(seed, side, sources, s.grassDensity).entries()) {
  poses.push({ id: 'prairie-42/repeat/' + i, shape: shapes[source].id, x, z, turn })
}
const counts = [
  shapes.length,
  poses.length,
  ...['blades', 'heads'].map((k) => shapes.reduce((n, g) => n + g[k].length, 0)),
]
assert.deepEqual(counts, [9, 107, 1856, 53])
const data = { seed, parameters: p, settings: s, sideM: side, shapes, poses }
const dir = new URL('build/', import.meta.url)
mkdirSync(dir, { recursive: true })
const output = new URL('prairie.json', dir)
writeFileSync(output, JSON.stringify(data) + '\n')
console.log(fileURLToPath(output), 'shapes, poses, blades, heads', counts)

if (process.argv[2]) {
  const rust = JSON.parse(readFileSync(process.argv[2], 'utf8'))
  assert.equal(rust.seed, seed)
  assert.equal(rust.density, s.grassDensity)
  assert.equal(rust.plants.length, shapes.length)
  assert.equal(rust.repeats.length, poses.length - shapes.length)
  let worst = 0
  function compare(a, b, label) {
    assert.equal(a.length, b.length, label)
    for (let i = 0; i < a.length; i++) {
      const delta = Math.abs(a[i] - b[i])
      assert(delta < 1e-9, label + ' component ' + i + ' differs by ' + delta)
      worst = Math.max(worst, delta)
    }
  }
  compare([side], [rust.side_m], 'side')
  for (const [i, g] of shapes.entries()) {
    const ref = rust.plants[i]
    assert.equal(g.seed, ref.seed)
    assert.equal(g.blades.length, ref.blades.length)
    assert.equal(g.heads.length, ref.heads.length)
    for (const [j, b] of g.blades.entries()) {
      const values = (b) => [...b.origin, ...b.dir, ...b.side, b.len, b.half, b.bend, b.twist]
      compare(values(b), values(ref.blades[j]), b.id)
    }
    for (const [j, h] of g.heads.entries()) {
      const other = ref.heads[j]
      assert.equal(h.parent, other.parent)
      compare(
        [...h.origin, ...h.dir, h.size, h.turn],
        [...ref.shoots[h.parent][h.node], ...other.dir, other.size, other.turn],
        h.id,
      )
    }
  }
  for (const [i, q] of poses.entries()) {
    const r = i < shapes.length ? { ...rust.plants[i], source: i, turn: 0 } : rust.repeats[i - shapes.length]
    assert.equal(q.shape, shapes[r.source].id)
    compare([q.x, q.z, q.turn], [r.x, r.z, r.turn], q.id)
  }
  console.log('Largest absolute geometry or pose difference', worst)
}

// The two optional files come directly from the native stand example.
// Compare the exported layout before any GPU-specific reordering or packing.
if (process.argv[3]) {
  const bytes = readFileSync(process.argv[3])
  const blades = shapes.flatMap((g) => g.blades)
  assert.equal(bytes.length, 64 * blades.length)
  let maxError = 0
  for (const [i, b] of blades.entries()) {
    const words = [...b.origin, b.len, ...b.dir, b.half, ...b.side, b.bend, ...b.linearRGB, b.twist]
    words.forEach((v, j) => {
      const error = Math.abs(v - bytes.readFloatLE(64 * i + 4 * j))
      assert(error < 1e-6, b.id + ' field ' + j)
      maxError = Math.max(maxError, error)
    })
  }
  console.log('Largest float32 blade difference', maxError)
}
if (process.argv[4]) {
  const bytes = readFileSync(process.argv[4])
  assert.equal(bytes.length, 16 * poses.length)
  for (const [i, q] of poses.entries()) {
    assert.equal(shapes[bytes.readUInt32LE(i * 16)].id, q.shape)
    for (const [j, v] of [q.x, q.z, q.turn].entries())
      assert.equal(bytes.readFloatLE(i * 16 + 4 * (j + 1)), Math.fround(v), q.id)
  }
  console.log('Matched all packed poses')
}
