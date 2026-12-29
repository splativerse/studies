import test from 'node:test'
import assert from 'node:assert/strict'
import track from '../../atlas/escape.json' with { type: 'json' }

test('VPLanet reference aligns star and planet, conserves the core and resolves envelope loss', () => {
  assert.equal(track.rows.length, 101)
  for (const [i, [time, L, xuv, flux, mass, h, radius]] of track.rows.entries()) {
    assert.equal(time, i / 10)
    assert(L > xuv && xuv > 0 && radius > 0)
    // Inverse square law at 0.1 AU. The file rounds XUV in solar units.
    assert(Math.abs((flux * track.orbitAU ** 2) / xuv - 1361) < 15)
    assert(Math.abs(mass - h - 1.94) < 2e-6)
    if (i) assert(h <= track.rows[i - 1][5])
  }
  assert.equal(track.rows.find((r) => r[5] === 0)[0], 6.4)
})
