import { test } from 'node:test'
import assert from 'node:assert/strict'
import { climate, environment, buoyancy } from '../src/climate.js'
import { tank, groupSpeed } from '../src/transport.js'
import { preset, omega, atlas, check, presets } from '../src/model.js'
import { field } from '../src/field.js'
import { fitSurface, reconstruct, errors, blend } from '../src/gaussian.js'
import { readFileSync } from 'node:fs'
const approx = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, a + ' vs ' + b)
const wave = preset('Swell over a shelf')
test('group velocity agrees with numerical dispersion and deep wave limit', () => {
  const k = 2
  approx(groupSpeed(wave, k), (omega(wave, k + 0.0001) - omega(wave, k - 0.0001)) / 0.0002)
  approx(groupSpeed({ ...wave, tension: 0 }, k), (0.5 * omega({ ...wave, tension: 0 }, k)) / k)
})
test('steady wave transfers close at each boundary, including current work', () => {
  for (const current of [0, 1, 4]) {
    const m = tank({ ...wave, current }, 1729),
      b = m.advance(12)
    approx(b.residual, 0)
    assert.ok(b.wind > 0 && b.breaking > 0 && b.bed > 0 && b.outgoing > 0)
    for (const band of m.bands)
      for (const a of band.cells) {
        approx(a.w + current * a.k, band.freq)
        assert.ok(a.E >= 0)
      }
  }
})
test('packet stays causal and rewinds exactly with positive and negative storage', () => {
  const p = preset('Passing wave group')
  const m = tank(p, 17)
  let releasing = false
  for (const t of [0, 1, 5, 12, 23, 50, 70]) {
    const b = m.advance(t)
    approx(b.residual, 0)
    if (b.storage < 0) releasing = true
    if (t === 1) assert.equal(m.col.at(-1).power, 0)
  }
  assert.ok(releasing)
  assert.deepEqual(m.advance(3), tank(p, 17).advance(3))
})
test('wind stress responds to gas composition, pressure and heading', () => {
  const p = preset('Wind fetch')
  const work = (q) => tank({ ...p, ...q }, 4).advance(0).wind
  assert.ok(work({ pressure: 170 }) > work({ pressure: 70 }))
  assert.ok(work({ gas: 'CO2', mix: 100 }) > work({ gas: 'H2', mix: 100 }))
  approx(work({ windAngle: 180 }), 0)
})
test('heat and material are accounted for over freezing, melting and precipitation', () => {
  const fresh = preset('Freezing lake')
  assert.ok(environment(fresh).cover > 0)
  const melt = environment({ ...fresh, initialIce: 50, gasT: 292, flux: 880 })
  assert.ok(melt.history.at(-1).solid < melt.history[0].solid)
  const hot = environment(wave, 70)
  assert.ok(hot.T > environment(wave).T)
  assert.ok(tank(wave, 3).env.T > environment(wave).T)
  for (const p of [wave, fresh, preset('Titan freeze')]) {
    const e = tank(p, 0).env
    approx(e.balanceJ, 0, 0.0001)
    for (const a of e.history) approx(a.liquid + a.solid + a.vapor, e.inventory)
  }
})
test('methane threshold changes fate and damps the swell', () => {
  const p = preset('Titan freeze'),
    a = tank(p, 4),
    b = tank({ ...p, pores: 15 }, 4)
  assert.ok(a.env.bedIce > 0 && a.env.cover === 0)
  assert.ok(b.env.cover > 0 && b.env.bedIce === 0)
  assert.ok(b.advance(3).ice > 0 && b.advance(3).outgoing < a.advance(3).outgoing)
  approx(buoyancy(p.rho, 492, b.env.air, b.env.ice.threshold).bulk, p.rho)
})
test('imported event adds its mass once and has a measurable impact', () => {
  for (const name of ['rain', 'methaneRain']) {
    const event = JSON.parse(readFileSync('examples/' + name + '.json', 'utf8'))
    const p = preset(name === 'rain' ? 'Wind fetch' : 'Titan freeze')
    const m = tank({ ...p, event }, 1)
    approx(m.env.inventory - environment(p).inventory, event.liquidKgM2 + event.solidKgM2)
    assert.ok(m.advance(10).rain > 0)
    approx(m.env.balanceJ, 0, 0.0001)
    assert.throws(() => check({ ...p, event: { ...event, liquidKgM2: -1 } }, 1))
    assert.throws(() => check({ ...p, event: { ...event, material: 'CO2' } }, 1))
  }
})
test('Gaussian tangent reconstruction covers the patch, keeps the source and reduces error with budget', () => {
  const f = field(wave, 1729, 160).frame(1)
  const snapshot = f.h.slice()
  const rms = [384, 1024, 2304].map((n) => {
    const rows = fitSurface(f, wave, 1729, n)
    const fit = reconstruct(rows, wave.span)
    assert.deepEqual(blend(f, fit, 1).h, snapshot)
    assert.ok(fit.h.every(Number.isFinite))
    return errors(f, fit, wave.span).heightRMS
  })
  assert.ok(rms[1] < rms[0] && rms[2] < rms[0])
  assert.deepEqual(f.h, snapshot)
  const flat = field({ ...wave, wind: 0, force: 0 }, 1729, 160).frame(1)
  const fit = reconstruct(fitSurface(flat, wave, 1729, 384), wave.span)
  assert.ok(fit.h.every((x) => x === 0))
})
