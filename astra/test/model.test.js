import test from 'node:test'
import assert from 'node:assert/strict'
import { stars, dwarfs, color, radiance, physical } from '../src/model.js'
test('dwarf grid covers all seven classes and decreases in temperature', () => {
  assert.equal(dwarfs.length, 21)
  assert.equal([...new Set(dwarfs.map((d) => d[0][0]))].join(''), 'OBAFGKM')
  assert(dwarfs.slice(1).every((s, i) => s[1] < dwarfs[i][1]))
})
test('solar point, Wien peak, inverse-square flux, energy balance', () => {
  const sun = stars.find((s) => s[0] === 'Sun')
  const ref = physical(sun, 1, 0.3)
  assert.equal(ref.luminosity, 1)
  assert.equal(ref.flux, 1361)
  assert(Math.abs(ref.peak - 502) < 1)
  assert(Math.abs(ref.equilibrium - 254.6) < 0.1)
  assert.equal(physical(sun, 2, 0.3).flux, ref.flux / 4)
  assert.equal(physical(sun, 1, 1).equilibrium, 0)
})
test('each continuum peaks in the plot and gives the same power at the matched orbit', () => {
  for (const star of stars) {
    const { peak, T, equalFluxAU } = physical(star, 1, 0)
    assert(Math.abs(physical(star, equalFluxAU, 0.3).flux - 1361) < 1e-8)
    assert(Math.abs(radiance(peak, T) - 1) < 1e-6)
    assert(radiance(peak * 0.9, T) < 1 && radiance(peak * 1.1, T) < 1)
    assert(color(T).every((x) => x >= 0 && x <= 255))
  }
})
