import test from 'node:test'
import assert from 'node:assert/strict'
import { base } from '../../atlas/checks.js'
import { cloud } from '../../atlas/field.js'
import { observerDefaults, column, zodiacal } from '../src/observer.js'
import { filaments } from '../src/structure.js'
import { catalog, generate } from '../src/model.js'
import { selectBand, grid, continuum, extinction, templates, validateBand } from '../../atlas/spectral.js'
const p = { ...base, ...observerDefaults, mono: true, nm: 550, pitch: 0, yaw: 0 }
test('a centered ray sees half a symmetric tilted Gaussian and decreases monotonically through the volume', () => {
  const c = cloud(42)
  c.put([0, 0, 0], 0.1, 1, [1, 1, 1], [1, 2, 3], 3)
  const f = c.finish()
  const at = (depthAt) => column(f, { ...p, depthAt }).fraction
  assert(Math.abs(at(0) - 0.5) < 1e-7)
  assert(at(-1) < 1e-7 && at(1) > 0.99999)
  assert(at(0.1) > at(0.01))
})
test('zodiacal light responds to elongation, scale height, wavelength and dust abundance', () => {
  const near = zodiacal(p, 0.5, 0)
  assert(near > zodiacal(p, Math.PI, 0))
  assert(zodiacal({ ...p, zDust: 0 }, 0.5, 0) === 0)
  assert(zodiacal({ ...p, zHeight: 0.4 }, 0.5, 0) < near)
  assert(zodiacal({ ...p, nm: 2500 }, 0.5, 0) < near)
})
test('all morphology families are attainable and parent locations survive a detail change', () => {
  const families = new Set()
  for (let seed = 0; seed < 50; seed++) families.add(filaments({ ...base, seed }).morphology.name)
  assert.equal(families.size, 5)
  const a = generate({ ...base, id: 'nursery' }),
    b = generate({ ...base, id: 'nursery', count: 8000 })
  assert.deepEqual(a.shadows, b.shadows)
  assert.deepEqual(a.lights, b.lights)
})
test('spectral grid covers both ends, varies with temperature and separates line and dust channels', () => {
  assert.deepEqual([grid[0], grid.at(-1), grid.length], [300, 2500, 2201])
  assert(continuum(300, 27000) > continuum(300, 4200))
  assert(continuum(2500, 1500) > continuum(2500, 7600))
  assert(extinction(300) > extinction(550) && extinction(550) > extinction(2500))
  assert(templates.gas[356] > templates.gas[340] * 4)
  assert.throws(() => validateBand({ ...p, nm: 299 }))
  assert.throws(() => validateBand({ ...p, nm: 2501 }))
  for (const id in catalog) {
    const f = generate({ ...base, id })
    const a = selectBand(f, { ...p, id, nm: 300 }),
      b = selectBand(f, { ...p, id, nm: 2500 })
    assert(a.scene.rows.every(Number.isFinite))
    assert(a.data.values.every((v) => Number.isFinite(v) && v >= 0))
    assert.notDeepEqual(a.scene.rows, b.scene.rows)
    assert.deepEqual(a.data.values, b.data.values)
  }
})
