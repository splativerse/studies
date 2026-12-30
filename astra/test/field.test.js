import test from 'node:test'
import assert from 'node:assert/strict'
import { stars } from '../src/model.js'
import { activity } from '../src/activity.js'
import { starField } from '../src/field.js'
import { checkCurves, fieldOptions as p } from '../../atlas/curve-checks.js'
import { settings } from '../../atlas/body-view.js'
test('every stellar class supplies curved streams and compact surface tracers', () => {
  for (const star of stars) {
    const q = activity(star)
    const source = { star, q, seed: p.seed, spots: 0.4 }
    const result = starField(source, p)
    checkCurves(result.field, p, result.entry, 'astra')
    const bare = starField(source, { ...p, outer: false })
    assert.ok(bare.field.rows.length < result.field.rows.length)
    assert.deepEqual(starField(source, p), result)
    assert.notDeepEqual(starField({ ...source, q: { ...q, tilt: 82 } }, p).field.sweeps, result.field.sweeps)
  }
})
test('field settings restore defaults for older studies and validate kernel controls', () => {
  const q = settings()
  assert.deepEqual(settings(q), q)
  for (const invalid of [
    { kernel: 'wrong' },
    { gradient: 2 },
    { count: -1 },
    { reach: Infinity },
    { mix: 1.1 },
  ]) {
    assert.throws(() => settings({ ...q, ...invalid }))
  }
})
