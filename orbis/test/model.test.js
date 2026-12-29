import test from 'node:test'
import assert from 'node:assert/strict'
import { classify, evolve, grid, defaults, axes, experiments, surface } from '../src/model.js'
test('inclusive composition boundaries and separate thermal and mass bins', () => {
  for (const [gas, ice, family] of [
    [0, 0, 'R'],
    [0, 0.002, 'I'],
    [0.0001, 0.5, 'E'],
    [0.01, 0.1, 'N'],
    [0.5, 0.1, 'G'],
  ]) {
    assert.equal(classify(1, gas, ice, 255).code, family + '5·T4')
  }
  assert.equal(classify(2000, 0.96, 0, 12).code, 'G9·T9')
})
test('each population spans its chosen axes and keeps a finite mass budget', () => {
  const families = new Set()
  for (const [x, y, custom, range] of Object.values(experiments)) {
    for (const age of [0.01, 1, 15, 4500, 10000]) {
      const items = grid({ x, y, base: { ...defaults, ...custom }, range, age })
      assert.equal(items.length, (range ?? axes[x][2]).length * axes[y][2].length)
      for (const { body: b, p } of items) {
        assert(b.core > 0 && b.core <= p.solids)
        assert(b.gas >= 0 && b.gas <= b.captured && b.captured <= p.gas)
        assert.equal(b.core + b.gas, b.mass)
        assert(b.cross == null || b.cross <= p.clear + 1e-9)
        assert(Number.isFinite(b.temp))
        families.add(b.family)
      }
    }
  }
  assert.equal(families.size, 5)
})
test('fixed core, short disk, long disk, loss after dispersal and exhausted gas', () => {
  const early = evolve({ ...defaults, clear: 0.5 }, 1e3)
  const late = evolve(defaults, 1e3)
  assert.equal(early.core, late.core)
  assert.equal(early.cross, null)
  assert(late.cross < defaults.clear && late.family === 'G')
  assert.equal(evolve(defaults, defaults.clear).captured, late.captured)
  assert.equal(evolve({ ...defaults, loss: 100 }, 1e3).gas, 0)
  assert.equal(evolve({ ...defaults, gas: 0 }, 1e3).gas, 0)
})
test('inherited weakening can change a solid shell, never a buried one', () => {
  const p = { ...defaults, gas: 0, solids: 1 }
  const b = evolve(p, 4500)
  assert.equal(surface(p, b, false).kind, 'plume')
  assert.equal(surface(p, b, true).kind, 'plates')
  assert.equal(surface(p, b, true).scale, 40)
  assert.equal(surface(defaults, evolve(defaults, 4500), true).kind, 'gas')
})
