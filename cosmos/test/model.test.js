import test from 'node:test'
import assert from 'node:assert/strict'
import { base, check } from '../../atlas/checks.js'
import { catalog, generate } from '../src/model.js'
import { members } from '../src/association.js'
import { stride } from '../../atlas/field.js'
check('cosmos', catalog, generate)
test('web changes with seed and richness', () => {
  const p = { ...base, id: 'web' }
  const a = generate(p)
  assert.notDeepEqual(a.rows, generate({ ...p, seed: 10 }).rows)
  assert.notDeepEqual(a.rows, generate({ ...p, structure: 1.6 }).rows)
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
