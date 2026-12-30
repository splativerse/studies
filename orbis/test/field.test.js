import test from 'node:test'
import assert from 'node:assert/strict'
import { grid, defaults } from '../src/model.js'
import { collision, preset } from '../src/impact.js'
import { planetField } from '../src/field.js'
import { checkCurves, fieldOptions as p } from '../../atlas/curve-checks.js'
import { visible } from '../../atlas/foreground.js'
import { stride } from '../../atlas/field.js'
const disk = { grain: 1, result: { mass: 0.0001, limit: 2.4 } }
test('small bodies, planets and impact remnants keep a surface when the ring dissipates', () => {
  const items = grid({ base: defaults, x: 'solids', y: 'clear', age: 4500 })
  for (const item of [items[0], items[8], items.at(-1), collision(preset('Moon-forming analogue'))]) {
    const source = { seed: p.seed, item, disk }
    const result = planetField(source, p)
    checkCurves(result.field, p, result.entry, 'orbis')
    assert.equal(result.field.rows.length, 2 * p.count * stride)
    assert.deepEqual(result, planetField(source, p))
    const bare = planetField({ ...source, disk: { ...disk, result: { ...disk.result, mass: 0 } } }, p)
    assert.equal(bare.field.rows.length, p.count * stride)
    assert.deepEqual(bare, planetField(source, { ...p, outer: false }))
  }
})
test('opaque preview hides distant debris only behind the primary', () => {
  assert.equal(visible(0, 0, -2, -2, 0, 1), 0)
  assert.equal(visible(2, 0, -2, -2, 0, 1), 1)
  assert.equal(visible(0, 0, 2, 2, 0, 1), 1)
  assert.equal(visible(0, 0, -2, -2, 0, 0), 1)
})
