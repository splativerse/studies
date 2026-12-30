import test from 'node:test'
import assert from 'node:assert/strict'
import { base } from '../../atlas/checks.js'
import { stride } from '../../atlas/field.js'
import { catalog, generate } from '../src/model.js'
import { galaxies } from '../src/galaxy.js'
import { rootKernel, child, resolve, stellar } from '../src/stars.js'
const p = { ...base, id: 'spiral' }
const ref = generate(p)
const root = rootKernel(ref, p, 'open', 2, 32)
test('disjoint populations cover the field and distinguish extinction from emission', () => {
  for (const id of galaxies) {
    const q = generate({ ...p, id })
    let offset = 0
    for (const pop of q.populations) {
      assert.equal(offset, pop.start)
      for (let j = offset; j < offset + pop.count; j++)
        assert.equal(q.rows[j * stride + 13], pop.key === 'dust' ? 3 : 1)
      offset += pop.count
    }
    assert.equal(offset, p.count)
    assert(q.nativeShapes.every(Number.isFinite))
  }
})
test('child mixture preserves total weight, centroid and all second moments', () => {
  const children = Array.from({ length: 8 }, (_, i) => child(root, i))
  const average = (fn) => children.reduce((a, b) => a + fn(b) * b.weight, 0)
  assert.equal(
    average(() => 1),
    1,
  )
  for (let i = 0; i < 3; i++) {
    assert(Math.abs(average((c) => c.center[i]) - root.center[i]) < 1e-9)
    for (let j = 0; j < 3; j++) {
      const cov = (c) => c.basis.reduce((s, row) => s + row[i] * row[j], 0)
      const after = average((c) => cov(c) + (c.center[i] - root.center[i]) * (c.center[j] - root.center[j]))
      assert(Math.abs(cov(root) - after) < 1e-7)
    }
  }
})
test('sampling follows stable addresses across levels and rendering budgets', () => {
  const full = resolve(root, '')
  assert.equal(new Set(full.stars.map((x) => x.id)).size, 256)
  const sub = resolve(root, '3')
  for (const a of full.stars.filter((s) => s.id.startsWith(sub.ancestry.at(-1).id + '/')))
    assert.deepEqual(
      sub.stars.find((s) => s.id === a.id),
      a,
    )
  const other = generate({ ...p, count: 8000, detail: 0.1 })
  for (const pop of ref.populations.filter((r) => stellar.includes(r.key))) {
    const query = (f) => resolve(rootKernel(f, p, pop.key, 1, catalog[p.id][1]), '526')
    assert.deepEqual(query(ref), query(other))
  }
})
import { coarsen } from '../src/coarsen.js'
test('paired fields preserve moments, color and population membership', () => {
  let f = ref
  for (const bins of [32, 8]) {
    const o = coarsen(f.rows, f.populations, bins)
    assert(o.rows.length < f.rows.length)
    for (const [n, pop] of f.populations.entries()) {
      const next = o.populations[n]
      for (let i = pop.start; i < pop.start + pop.count; i++) {
        assert(o.parentOf[i] >= next.start && o.parentOf[i] < next.start + next.count)
      }
      const moments = (a, group) => {
        const values = Array(13).fill(0)
        for (let i = group.start; i < group.start + group.count; i++) {
          const j = i * stride,
            [x, y, z, xx, xy, xz, yy, yz, zz, w, r, g, b] = a.slice(j, j + 13)
          ;[
            1,
            x,
            y,
            z,
            xx + x * x,
            xy + x * y,
            xz + x * z,
            yy + y * y,
            yz + y * z,
            zz + z * z,
            r,
            g,
            b,
          ].forEach((v, k) => (values[k] += w * v))
        }
        return values
      }
      const m = moments(f.rows, pop)
      moments(o.rows, next).forEach((v, k) => assert(Math.abs(v - m[k]) < 1e-10))
    }
    f = o
  }
})
