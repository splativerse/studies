import test from 'node:test'
import assert from 'node:assert/strict'
import { base, check } from '../../atlas/checks.js'
import { catalog, generate } from '../src/model.js'
check('cosmos', catalog, generate)
test('web changes with seed and richness', () => {
  const p = { ...base, id: 'web' }
  const a = generate(p)
  assert.notDeepEqual(a.rows, generate({ ...p, seed: 10 }).rows)
  assert.notDeepEqual(a.rows, generate({ ...p, structure: 1.6 }).rows)
})
