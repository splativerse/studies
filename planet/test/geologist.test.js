import test from 'node:test'
import assert from 'node:assert/strict'
import { basin, survey, compare } from '../scripts/geologist.js'
import { readRim } from '../src/rim-reader.js'
import { measure } from '../scripts/read-ground.mjs'

for (const [seed, radiusM] of [
  [1, 1737400],
  [4, 2100000],
]) {
  test('rim change over a rotated cube seam ' + seed, () => {
    const request = { phrase: 'worn rim', seed, radiusM }
    const a = survey(request),
      b = survey({ ...request, phrase: 'fresh rim' }, true)
    assert.ok(compare(a.report.reading, b.report.reading))
    assert.deepEqual(a.report.identity, b.report.identity)
    assert.equal(a.report.diameterM, b.report.diameterM)
    for (const { report: r } of [a, b]) {
      assert.ok(r.seam >= 257)
      assert.ok(Math.abs(r.reading.diameterM / r.diameterM - 1) < 0.1)
      assert.ok(Math.hypot(...r.reading.centrePx.map((v) => v - 128)) < 1)
    }
    assert.notEqual(a.report.revision, b.report.revision)
    assert.deepEqual(survey(request, true), a)
    assert.deepEqual(survey({ ...request, name: 'another' }).height, a.height)
    assert.deepEqual(survey({ ...request, dry: true }).height, a.height)
    assert.notDeepEqual(a.loose, b.loose)
    // A band outside the support must remain at the original datum.
    for (let i = 0; i < a.height.length; i++) {
      if (Math.abs((i % 257) - 128) > 100 || Math.abs(Math.floor(i / 257) - 128) > 120) {
        assert.equal(a.height[i], 5000)
        assert.equal(b.height[i], 5000)
      }
    }
  })
}
test('open troughs, extreme wear and unsupported requests cannot qualify', () => {
  assert.throws(() => basin({ phrase: 'river' }), /Unsupported/)
  const trough = Float32Array.from({ length: 257 ** 2 }, (_, i) => Math.abs((i % 257) - 128))
  assert.equal(readRim(trough, 257, 90, 90).status, 'unknown')
  const extreme = survey({ phrase: 'worn rim', extreme: true })
  assert.equal(compare(extreme.report.reading, survey({ phrase: 'fresh rim' }).report.reading), false)
})
test('direct geometry on a calibrated plane and unsupported samples', () => {
  const b = Buffer.alloc(512 * 512 * 4)
  assert.equal(measure(b).steepFraction, 0)
  for (let i = 0; i < 512 ** 2; i++) b.writeFloatLE((i % 512) * 30, i * 4)
  const measured = measure(b)
  assert.equal(measured.steepFraction, 1)
  assert.equal(measured.reliefM, 115 * 120)
  b.writeFloatLE(NaN)
  assert.equal(measure(b).status, 'unknown')
  assert.equal(measure(b.subarray(1)).status, 'unknown')
})
