import assert from 'node:assert/strict'
import test from 'node:test'
import { inheritedSurvey, side } from '../scripts/inherited.js'

const total = (v) => v.reduce((a, b) => a + b, 0)
const stored = (v) => v.coarse.map((m, i) => m + v.fines[i])

for (const seed of [704, 9354]) {
  test('present runoff leaves inherited geometry intact, seed ' + seed, () => {
    const dry = inheritedSurvey({ seed })
    const wet = inheritedSurvey({ seed, liquid: true })
    const intact = inheritedSurvey({ seed, depth: 0 })
    assert.equal(dry.id, wet.id)
    assert.deepEqual(dry.groundM, wet.groundM)
    assert.equal(total(dry.flowM3Day), 0)
    // Independent cross-profile through the chute and accumulation below it.
    const row = (v, y) => v.groundM.slice(y * side, (y + 1) * side)
    const relief = (v) => Math.max(...row(v, 44)) - Math.min(...row(v, 44))
    assert.ok(relief(dry) > 75)
    assert.equal(relief(intact), 0)
    const flux = wet.flowM3Day.slice(58 * side, 59 * side)
    assert.ok(Math.max(...flux.slice(42, 55)) > 100 * 8.1)
  })

  test('dry fall, wet delivery and in-place reworking, seed ' + seed, () => {
    const dry = inheritedSurvey({ seed })
    const reworked = inheritedSurvey({ seed, impacts: 8 })
    const wet = inheritedSurvey({ seed, streamDelivery: true })
    assert.ok(dry.tracks[0] < 32 * side && dry.tracks.at(-1) > 58 * side)
    assert.equal(total(dry.fines), 0)
    assert.ok(total(reworked.fines) > 0)
    assert.deepEqual(stored(dry), stored(reworked))
    assert.equal(total(reworked.flowM3Day), 0)
    assert.ok(wet.tracks.at(-1) > dry.tracks.at(-1))
    for (const opts of [{}, { liquid: true }, { impacts: 8 }, { streamDelivery: true }, { releaseKg: 0 }]) {
      const whole = inheritedSurvey({ seed, ...opts })
      if (opts.releaseKg === 0) assert.deepEqual(whole.tracks, [])
      assert.equal(total(stored(whole)) + whole.exported, opts.releaseKg ?? 10000)
      for (const split of [32, 61])
        for (const reverse of [true, false])
          assert.deepEqual(inheritedSurvey({ seed, split, reverse, ...opts }), whole)
    }
  })
}

test('invalid inputs cannot wrap the solid mass ledger', () => {
  for (const releaseKg of [-1, 0.1, 2 ** 32])
    assert.throws(() => inheritedSurvey({ releaseKg }), /Invalid history/)
})
