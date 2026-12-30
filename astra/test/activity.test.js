import test from 'node:test'
import assert from 'node:assert/strict'
import { stars, physical } from '../src/model.js'
import { activity, emission, wind, zones, variable } from '../src/activity.js'
test('each stellar reference covers its full radius and has a finite wind', () => {
  for (const star of stars) {
    const zs = zones(star)
    assert.equal(zs.at(-1)[1], 1)
    assert(zs.every(([, r], i) => r > (zs[i - 1]?.[1] || 0)))
    const q = activity(star),
      s = physical(star, 1, 0)
    const w = wind(s, q)
    assert(w.density > 0 && Number.isFinite(w.windPower))
    assert.equal(wind({ ...s, R: 2 * s.R }, q).density, w.density / 4)
    assert.equal(wind(s, { ...q, speed: q.speed * 2 }).density, w.density / 2)
  }
})
test('spectrum conserves thermal power over logarithmic energy and adds a flare separately', () => {
  for (const star of stars) {
    const q = activity(star)
    let sum = 0
    for (let i = -800; i < 800; i++) {
      const a = emission(10 ** (i / 100), star[1], q)
      assert(Number.isFinite(a.total) && a.total >= a.thermal)
      sum += (a.thermal * Math.LN10) / 100
    }
    assert(Math.abs(sum - 1) < 1e-8)
    assert(emission(1e6, star[1], { ...q, flare: 100 }).total > emission(1e6, star[1], q).total)
  }
})
test('dust attenuates one sightline while the underlying cycle repeats', () => {
  const q = { day: 460, dust: 2, pulse: 6 }
  const a = variable(q)
  assert.equal(a.intrinsic, variable({ ...q, dust: 0 }).intrinsic)
  assert(a.observed < variable({ ...q, dust: 0 }).observed)
  assert(Math.abs(variable(q, 60).intrinsic - a.intrinsic) < 1e-12)
})
