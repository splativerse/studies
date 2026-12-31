import { labPreset } from '../src/catalogue.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { experiment, preset, worlds, vary } from '../src/model.js'
import { weather } from '../../atmos/src/weather.js'
import { eddyField } from '../../atmos/src/eddies.js'
import { projector } from '../../atmos/src/projection.js'

for (const name of ['Mixed coast', 'Narrow jets']) {
  test(name + ' tracer preserves winds and site identity across seeks', () => {
    const p = { ...labPreset(name), projectionPct: 0, eddyPct: 0 }
    const model = experiment(p, { projectVelocity: projector(), eddyField })
    const control = experiment(p, {
      terrain: model.terrain,
      source: model.source,
      projectVelocity: projector(),
      eddyField: (f) => eddyField(f, { withSpin: false }),
    })
    const a = model.frame(64)[1],
      b = control.frame(64)[1]
    assert.deepEqual(a.field.data, b.field.data)
    assert.ok(a.sites.some((s, i) => s.kind !== b.sites[i].kind))
    for (const site of a.sites) {
      const other = b.sites[site.id]
      assert.equal(other.seed, site.seed)
      assert.deepEqual(other.xyz, site.xyz)
    }
    const { at } = weather(a.field)
    assert.ok(Math.abs(at(-1, 0, 1e-11).detail - at(-1, 0, -1e-11).detail) < 1e-6)
    for (const sign of [-1, 1]) {
      const pole = at(0, sign, 0)
      assert.ok(Number.isFinite(pole.detail))
    }
    model.frame(1_000_000)
    const replay = model.frame(64)[1]
    assert.deepEqual(
      a.sites.map((s) => [s.kind, s.local.detail]),
      replay.sites.map((s) => [s.kind, s.local.detail]),
    )
  })
}

test('catalogue mixes, shared masks, both wind models and fractional seeks', () => {
  for (const name of [
    'Mixed coast',
    'Methane lakes',
    'Narrow jets',
    'Wide belts',
    'Retrograde',
    'Fast jets',
  ]) {
    const p = labPreset(name)
    assert.ok(p.projectionPct > 0 && p.projectionPct < 100 && p.eddyPct > 0)
    const model = experiment({ ...p, seed: 720 })
    const [left, right] = model.frame(64.5)
    if (model.terrain) assert.equal(left.field.data, right.field.data)
    else assert.equal(left.field.mode, 'analytic')
    for (const { field, sites } of [left, right]) {
      const plain = weather({ ...field, settings: { ...field.settings, eddyPct: 0 } })
      assert.ok(
        sites.some((s) => s.local.detail !== plain.at(...s.xyz).detail),
        name,
      )
      assert.ok(sites.every((s) => Number.isFinite(s.local.detail)))
      assert.ok(field.upper.data.every(Number.isFinite))
    }
    model.frame(77)
    assert.deepEqual(model.frame(64.5)[1].sites, right.sites)
  }
})
test('legacy, dry and airless fixtures stay inexpensive', () => {
  for (const name of Object.keys(worlds)) {
    const p = labPreset(name)
    if (p.medium === 'none' || p.humidity < 20) {
      assert.equal(p.projectionPct, 0, name)
      assert.equal(p.eddyPct, 0, name)
      assert.equal(vary(p, 21).eddyPct, 0, name)
    }
    assert.equal(preset(name).projectionPct, 0)
    assert.equal(preset(name).eddyPct, 0)
  }
})
