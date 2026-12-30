import test from 'node:test'
import assert from 'node:assert/strict'
import { section } from '../../atlas/section.js'
import { layers } from '../src/interior.js'
import { defaults, grid, experiments } from '../src/model.js'
import { recipes, preset, collision, validateImpact } from '../src/impact.js'
import { disk } from '../src/rings.js'

function close(x, y) {
  assert(Math.abs(x - y) < Math.abs(y) * 1e-10 + 1e-35)
}
test('cutaway conserves mass and enclosed volume through growth and stripping', () => {
  for (const [x, y, custom, range] of Object.values(experiments)) {
    for (const age of [0.01, 2, 4500]) {
      for (const item of grid({ x, y, base: { ...defaults, ...custom }, range, age })) {
        const rows = layers(item, 32)
        close(
          rows.reduce((m, l) => m + l.mass, 0),
          item.body.mass,
        )
        const volume = rows.reduce((t, l) => t + l.mass / l.density, 0)
        assert.equal(rows.at(-1).outer, 1)
        for (const [i, l] of rows.entries()) {
          assert.equal(l.inner, rows[i - 1]?.outer ?? 0)
          assert(Math.abs(l.outer ** 3 - l.inner ** 3 - l.mass / l.density / volume) < 1e-12)
        }
      }
    }
  }
})
test('180 degrees opens a complete central section, narrower angles retain both limbs', () => {
  close(section(180)(0.3, 0.4).r, 0.5)
  assert.equal(section(45)(0.7, 0), null)
  assert.equal(section(45)(-0.7, 0), null)
  assert.equal(section(45)(0, 0).r, 0)
})
test('impact mass and water close and the core gets only the assigned metal', () => {
  for (const name of Object.keys(recipes)) {
    for (const sink of [0, 85, 100]) {
      const q = validateImpact({ ...preset(name), sink })
      const item = collision(q)
      const m = item.impact
      close(m.mantle + m.outerWater + m.core + m.escapedWater + m.ejecta, q.aMass + q.bMass)
      close(m.core, m.target.metal + (m.impactor.metal * sink) / 100)
      close(m.mixedWater + m.outerWater + m.escapedWater, m.target.water + m.impactor.water)
      close(
        layers(item, 0).reduce((t, r) => t + r.mass, 0),
        item.body.mass,
      )
      close(collision({ ...q, speed: q.speed * 2 }).impact.specific, 4 * m.specific)
    }
  }
  assert.throws(() => validateImpact({}))
})
test('tidal breakup, capture, spreading and satellite collision are separate assumptions', () => {
  const a = { density: 3, grain: 3, source: 'tides', amount: 0.1, pass: 1.5, bound: 30, time: 100, life: 100 }
  const q = disk(a)
  assert.equal(q.limit, 2.44)
  close(q.mass, 0.03 / Math.E)
  close(q.mass + q.removed + q.unbound, 0.1)
  for (const pass of [0.9, 2.44, 3]) assert.equal(disk({ ...a, pass }).mass, 0)
  assert.equal(disk({ ...a, bound: 0 }).mass, 0)
  close(disk({ ...a, pass: 4, source: 'impact' }).mass, q.mass)
})
