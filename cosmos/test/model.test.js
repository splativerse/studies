import test from 'node:test'
import assert from 'node:assert/strict'
import { base, check } from '../../atlas/checks.js'
import { catalog, generate } from '../src/model.js'
import { members } from '../src/association.js'
import { size } from '../src/bezier.js'
import { stride } from '../../atlas/field.js'
check('cosmos', catalog, generate)
test('web changes with seed and richness', () => {
  const p = { ...base, id: 'web' }
  const a = generate(p)
  assert.notDeepEqual(a.rows, generate({ ...p, seed: 10 }).rows)
  assert.notDeepEqual(a.rows, generate({ ...p, structure: 1.6 }).rows)
})

test('a cluster below one row per galaxy preserves stellar moments and separate gas sweeps', () => {
  const p = { ...base, id: 'cluster', structure: 2, seed: 42 }
  function moments(count) {
    const { rows, sweeps } = generate({ ...p, count })
    assert.equal(rows.length, count * stride)
    assert.equal(sweeps.length, count * size)
    const sum = Array(13).fill(0)
    let gas = 0
    for (let i = 0; i < count; i++) {
      const j = i * stride
      const [x, y, z, xx, xy, xz, yy, yz, zz, w, r, g, b, kind] = rows.subarray(j, j + stride)
      assert.equal(sweeps[i * size] > 0, kind === 0)
      if (kind === 0) gas += w
      else {
        const values = [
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
        ]
        values.forEach((value, k) => (sum[k] += w * value))
      }
    }
    assert(Math.abs(gas - 0.047) < 1e-7)
    return sum
  }
  const reference = moments(703) // 640 individual cores and 63 gas rows
  assert(Math.abs(reference[0] - members(p).reduce((sum, g) => sum + g.flux, 0)) < 1e-7)
  for (const count of [128, 256, 702])
    moments(count).forEach((v, k) => assert(Math.abs(v - reference[k]) < 1e-8))
})

test('a changed sample budget preserves association members, centres and integrated weights', () => {
  for (const id of ['group', 'cluster']) {
    const p = { ...base, id, structure: 1.6 }
    const catalog = members(p)
    assert(catalog.some((x) => x.disk))
    assert(catalog.some((x) => x.flux < catalog[0].flux / 100))
    assert(catalog.length > members({ ...p, structure: 1 }).length)
    assert.notDeepEqual(catalog, members({ ...p, seed: 414 }))
    for (const count of [2000, 8000]) {
      const { rows } = generate({ ...p, count })
      const byCenter = new Map(catalog.map((x) => [x.center.map(Math.fround).join(), x]))
      let gas = 0,
        stellar = 0
      for (let j = 0; j < rows.length; j += stride) {
        const center = Array.from(rows.subarray(j, j + 3)).join()
        byCenter.delete(center)
        if (rows[j + 13] === 0) gas += rows[j + 9]
        else stellar += rows[j + 9]
      }
      assert.equal(byCenter.size, 0)
      assert(Math.abs(stellar - catalog.reduce((sum, g) => sum + g.flux, 0)) < 1e-7)
      assert(Math.abs(gas - (id === 'cluster' ? 0.047 : 0.009)) < 1e-7)
    }
  }
})
