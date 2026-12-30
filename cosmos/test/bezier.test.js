import test from 'node:test'
import assert from 'node:assert/strict'
import { base } from '../../atlas/checks.js'
import { stride } from '../../atlas/field.js'
import { packet, ply } from '../../atlas/export.js'
import { bake, point, size, stencils } from '../src/bezier.js'
import { compose, link, types } from '../src/coupling.js'
import { catalog, generate } from '../src/model.js'
import { network, span } from '../src/web.js'
const sum = (f) => {
  let mass = 0
  for (let j = 9; j < f.rows.length; j += stride) mass += f.rows[j]
  return mass
}
test('every Cosmos example has finite, seeded, curved spatial primitives and retains parent indices', () => {
  for (const id in catalog) {
    const p = { ...base, id },
      f = link(generate(p), p)
    const data = packet(f, p, catalog[id], 'cosmos')
    assert.equal(f.sweeps.length, size * p.count)
    assert(f.sweeps.every(Number.isFinite))
    assert(
      data.bezier.curves.some(([i]) => {
        const c = f.sweeps.subarray(size * i, size * i + size)
        return point(c, 0.5).some((x, k) => Math.abs(x - 0.5 * (c[k + 1] + c[k + 10])) > 1e-6)
      }),
      id,
    )
    for (const record of data.bezier.curves) {
      assert.equal(record.length, data.bezier.schema.length)
      assert(record[0] < p.count && record[1] > 0)
    }
    const baked = bake(compose(f))
    assert(baked.rows.every(Number.isFinite))
    assert(Math.abs(sum(f) - sum(baked)) < 1e-6)
  }
})
test('integration weights, constants and linear slopes obey the normalized beta profile', () => {
  for (const stencil of stencils) {
    for (const g of [-1, 0, 1]) {
      let total = 0
      for (const { weight, u, center, axis } of stencil) {
        assert(Math.abs(center.reduce((a, b) => a + b) - 1) < 1e-10)
        assert(Math.abs(axis.reduce((a, b) => a + b)) < 1e-10)
        total += weight * (1 + g * u)
      }
      assert(Math.abs(total - 1) < 1e-12)
    }
  }
})
test('hybrid styles split the weight of each source, including gradients and endpoints', () => {
  const p = { ...base, id: 'walls' }
  const original = generate(p)
  for (const coupling of types) {
    for (const mix of [0, 0.33, 1]) {
      const f = link(original, { ...p, coupling, mix, gradient: -1 })
      const a = compose(f),
        b = bake(a)
      assert(Math.abs(sum(b) - sum(original)) < 1e-6)
      if (!mix) assert.deepEqual(b.rows, original.rows)
      if (mix === 1) assert(b.rows.length > original.rows.length)
      if (mix === 0.33 && coupling === 'knots') {
        const small = original.rows.length
        const pos = point(original.sweeps, f.links[3])
        for (let k = 0; k < 3; k++) assert(Math.abs(a.rows[small + k] - pos[k]) < 1e-6)
        const head = new TextDecoder().decode(ply(b, p).slice(0, 480))
        assert(head.includes('element vertex ' + b.rows.length / stride))
      }
    }
  }
})
test('cell boundaries meet at the same warped endpoints and omit box edges', () => {
  const mesh = network([
    [0.4, 0, 0],
    [0, 0.4, 0],
    [0, 0, 0.4],
    [-0.4, 0, 0],
    [0, 0, -0.4],
    [0, -0.4, 0],
  ])
  assert(mesh.edges.length > 0 && mesh.faces.length > 0)
  assert.equal(mesh.nodes.length, 1)
  for (const { x, y } of mesh.edges) {
    const forward = span(x, y, 1),
      back = span(y, x, 1)
    assert.deepEqual(forward[0], back[3])
    assert.deepEqual(forward[3], back[0])
  }
})
