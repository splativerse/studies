import test from 'node:test'
import assert from 'node:assert/strict'
import { defaults, check, titan, sample } from '../src/model.js'
import { column, medium } from '../src/parcel.js'
import { cloud } from '../src/volume.js'
import { cellVolume } from '../src/cell.js'
import { fallout } from '../src/fallout.js'
import { decks, deckParams, heightKm, windows } from '../src/decks.js'
import { generate, layers, sounding } from '../src/system.js'
import { bulk } from '../src/bulk.js'
import { recipe, restore } from '../src/atlas.js'
import { raster } from '../src/maps.js'

const profile = (deck) => ({ ...defaults, seededSize: true, ...deckParams(deck) })
const system = (params) => ({
  tool: 'Atmos systems',
  version: 1,
  type: 0,
  seed: 1729,
  params,
  minutes: 30,
  coupled: true,
  layers: { ...layers, low: 0, trop: heightKm(params) * 0.875 },
})

test('each deck uses a hydrostatic column, phase limit and pressure window in both views', () => {
  for (const deck of Object.keys(decks)) {
    const p = profile(deck)
    check(0, p)
    const r = system(p)
    const scene = generate(r)
    const rows = sounding(r, 0, 0)
    const site = scene.evolution.sites[0]
    assert.equal(rows.at(-1).km, heightKm(p))
    assert.ok(rows.every((a, i) => a.rho > 0 && a.hPa > 0 && (!i || a.hPa < rows[i - 1].hPa)))
    assert.ok(Math.abs(bulk(p, r.layers).sampleFraction - (1 - rows.at(-1).hPa / p.pressure)) < 1e-10)
    const [low, high] = decks[deck].band
    assert.ok(site.cloudTop > 16 && site.cloudTop <= r.layers.trop)
    assert.ok(
      site.cloudTopHpa >= low * 1000 - 1e-6 && site.cloudTopHpa < site.baseHpa && site.baseHpa <= high * 1000,
    )
    const v = cellVolume(scene, 0, 32)
    assert.ok(v.sigma.some((x) => x > 0) && v.sigma.every(Number.isFinite))
    const plane = { cx: 0, cz: 0, x: 0, z: 0, span: scene.span, level: site.cloudTop - 1 }
    scene.reference = v
    const section = raster(scene, plane, 90, 128, true)
    assert.ok(section.tau.slice(0, 90 * Math.floor(128 * (1 - 16 / heightKm(p)))).some((x) => x > 0))
    assert.ok(column(p).topP >= low * 1e5 - 1e-6)
    assert.ok(cloud(42, p, 20).sigma.some((x) => x > 0))
    if (p.liquid === 'methane') {
      assert.ok(medium(p).min < 70)
      assert.equal(fallout(v).event.liquidKgM2, 0)
    }
  }
  assert.equal(medium({ ...defaults, ...titan }).min, 90.67)
})

test('deep spans, dry and saturated extremes remain bounded through atlas sweeps and replay', () => {
  for (const deck in decks)
    for (const windowKm of windows) {
      const p = { ...profile(deck), windowKm }
      p.cap = Math.min(p.cap, windowKm)
      p.lift = Math.min(p.lift, windowKm)
      const state = { base: p, axes: ['pressure', 'lift', 'rh'], n: 2, seed: 123, varySeeds: true }
      const saved = recipe(state)
      assert.deepEqual(restore(JSON.parse(JSON.stringify(saved))), state)
      for (const params of saved.rows.flat().filter(Boolean)) {
        check(0, params)
        const s = column(params)
        assert.ok(s.top <= windowKm * 1000 && s.depth >= 0 && Number.isFinite(s.tau) && s.tau >= 0)
        assert.ok(s.profile.length <= 641)
        if (s.depth) assert.ok(s.topP >= decks[deck].band[0] * 1e5 - 1e-6)
      }
    }
  const p = profile('saturn')
  assert.equal(sample('lift', 1, p), 120)
  const dense = column({ ...p, retainedPercent: 3 })
  assert.ok(Math.abs(dense.tau / column(p).tau - 10) < 1e-8)
  assert.equal(dense.depth, column(p).depth)
  const short = system({ ...p, windowKm: 16, cap: 16, lift: 16 })
  assert.ok(generate(short).highest <= 14 + 1e-10)
  for (const bad of [
    { deck: 'unknown' },
    { windowKm: 512 },
    { pressure: 80000 },
    { liquid: 'methane' },
    { retainedPercent: -1 },
    { source: 'surface' },
  ])
    assert.throws(() => check(5, { ...p, ...bad }))
  assert.equal(sounding(system(defaults), 0, 0).at(-1).km, 16)
})
