import test from 'node:test'
import assert from 'node:assert/strict'
import { base } from '../../atlas/checks.js'
import { packet } from '../../atlas/export.js'
import { initial, start, end, orbit } from '../src/encounter.js'
import { catalog } from '../src/model.js'
import { galaxy } from '../src/galaxy.js'
import { rootKernel } from '../src/stars.js'
import { frame, validatePassage } from '../src/passage.js'

const p = { ...base, ...initial, id: 'pair' }
test('the softened relative orbit conserves angular momentum and approximately conserves energy', () => {
  const mu = 4.4985e-12 * 1.35e11 * (1 + p.ratio)
  const track = orbit(p)
  const energies = track.map(([x, z, u, v]) => 0.5 * (u * u + v * v) - mu / Math.hypot(x, z, 5))
  const L = track[0][0] * track[0][3] - track[0][1] * track[0][2]
  for (const [x, z, u, v] of track) {
    assert(Math.abs(x * v - z * u - L) < 1e-10)
    assert(Math.hypot(x, z) >= p.peri)
  }
  assert((Math.max(...energies) - Math.min(...energies)) / (mu / p.peri) < 0.001)
  const {
    centersKpc: [a, b],
    separationKpc,
  } = frame({ ...p, epoch: 0 }).passage
  assert.equal(separationKpc, p.peri)
  a.forEach((v, i) => assert(Math.abs(v + p.ratio * b[i]) < 1e-10))
})
test('turning off mutual gravity keeps the nominal pass speed and the disks bound to their hosts', () => {
  const pulled = frame(p).passage
  const control = frame({ ...p, gravity: 0 }).passage
  assert.equal(pulled.passSpeedKms, control.passSpeedKms)
  assert.deepEqual(control.outerBeyond125, [0, 0])
  assert(pulled.outerBeyond125[0] > 0.1)
  assert(pulled.outerBeyond125[1] > pulled.outerBeyond125[0] + 0.1)
  assert(control.separationKpc > pulled.separationKpc)
})
test('reversing the companion tilt changes its tidal response independently of the primary', () => {
  const q = { ...p, peri: 21, ratio: 0.68, epoch: 135 }
  const a = frame({ ...q, incline: 19 }).passage
  const b = frame({ ...q, incline: 161 }).passage
  assert.deepEqual(a.centersKpc, b.centersKpc)
  assert.equal(a.outerBeyond125[0], b.outerBeyond125[0])
  assert(a.outerBeyond125[1] > b.outerBeyond125[1] + 0.3)
})
test('rewinding recovers the same fields and Bézier segment, including at a knot', () => {
  const saved = frame(p)
  const knot = frame({ ...p, epoch: 108 })
  frame({ ...p, epoch: end })
  frame({ ...p, epoch: start })
  assert.deepEqual(knot, frame({ ...p, epoch: 108 }))
  assert.deepEqual(saved, frame(p))
  const out = packet(saved, p, catalog.pair, 'cosmos')
  const { startMyr, endMyr, controls } = out.motion
  assert.equal(controls.length, p.count)
  const t = (p.epoch - startMyr) / (endMyr - startMyr),
    s = 1 - t
  assert(t > 0 && t < 1)
  controls.forEach((c, i) => {
    for (let k = 0; k < 3; k++) {
      const expected = s ** 3 * c[k] + 3 * s * s * t * c[k + 3] + 3 * s * t * t * c[k + 6] + t ** 3 * c[k + 9]
      assert(Math.abs(expected - out.rows[i][k]) < 1e-6)
    }
  })
  const next = knot.motion.controls
  assert.equal(knot.motion.startMyr, endMyr)
  for (let i = 0; i < controls.length; i += 37) {
    for (let k = 0; k < 3; k++) {
      assert.equal(controls[i][9 + k], next[i][k])
      assert(Math.abs(controls[i][9 + k] - controls[i][6 + k] - next[i][k + 3] + next[i][k]) < 1e-10)
    }
  }
})
test('stellar addresses follow the same encounter across budgets and extreme inputs remain finite', () => {
  const a = galaxy(p),
    b = galaxy({ ...p, count: 8000 })
  for (const slot of [0, 1])
    assert.deepEqual(rootKernel(a, p, 'tails', slot, 100), rootKernel(b, p, 'tails', slot, 100))
  const headOn = frame({ ...p, peri: 0, ratio: 1, epoch: 0 })
  assert.equal(headOn.passage.separationKpc, 0)
  assert(headOn.rows.every(Number.isFinite))
  for (const bad of [
    { epoch: end + 1 },
    { gravity: 1.01 },
    { ratio: 0 },
    { incline: NaN },
    { passSpeed: 0 },
    { peri: -0.5 },
  ]) {
    assert.throws(() => validatePassage({ ...p, ...bad }))
  }
})
