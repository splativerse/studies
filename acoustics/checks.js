import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaults, channel, media, path } from './physics.js'
import { geometry, reflections, reflect } from './echo.js'
import { render, renderer } from './render.js'
import { clip, peak, RATE, TAU } from './dsp.js'
import { recipe, loadRecipe } from './recipe.js'
import { wav } from './wav.js'
function near(a, b, tolerance = 1e-5) {
  assert.ok(Math.abs(a - b) < tolerance, a + ' vs ' + b)
}
export function checkLab(id, sources, generate) {
  const source = Object.keys(sources)[0]
  const base = recipe(sources, source, 'air')
  test('air and ocean reference speeds, absorption and unit conversion', () => {
    const c = channel(base)
    near(c.speed, 343.23, 0.01)
    near(c.absorption(1000) * 1000, 4.8, 0.01)
    near(channel({ ...base, pressure: 90 }).speed, c.speed)
    assert(c.speed > channel({ ...base, temperature: 0 }).speed)
    near(path(c, 20, 250).spread - path(c, 10, 250).spread, 6.0206, 0.001)
    near(channel({ ...defaults('sea'), temperature: 10, depth: 0 }).speed, 1489.8034, 0.01)
    assert(channel(defaults('sea')).absorption(4000) < c.absorption(4000))
    const mars = channel(defaults('mars'))
    near(mars.velocity(8000) - mars.velocity(100), 10, 0.1)
    near(mars.absorption(8500), (0.34 * 20) / Math.LN10)
    for (const m of Object.keys(media).filter((k) => k !== 'vacuum')) {
      const a = channel(defaults(m))
      assert(a.speed > 0 && a.absorption(1000) >= 0)
    }
  })
  test('propagation delays a steady tone, preserves its pitch, and applies the predicted loss', () => {
    const e = clip(0.05, 0.3, 'tone', 1000)
    for (let i = 0; i < e.samples.length; i++) e.samples[i] = Math.sin((TAU * 1000 * i) / RATE)
    const p = { ...base, range: 340 }
    const r = render([e], p),
      a = path(channel(p), 340, 1000)
    const start = Math.round(r.log[0].arrival * RATE)
    near(start / RATE, 0.05 + a.time, 1 / RATE)
    const y = r.listener[0]
    assert.equal(peak(y.subarray(0, start)), 0)
    const amplitude = peak(y.subarray(start + 1200, start + 4800))
    near(-20 * Math.log10(amplitude / peak(r.source[0])), a.loss, 0.02)
    let count = 0
    for (let i = start + 1201; i < start + 6001; i++) if (y[i] > 0 && y[i - 1] <= 0) count++
    assert(Math.abs(count - 200) <= 1)
  })
  test('sloped paths obey the reflection law and reject invalid bounce orders', () => {
    const p = { ...base, range: 30, echo: 20, second: 15 }
    const flat = geometry(p)
    assert.equal(flat.rays.length, 8)
    near(flat.rays[1].length, 50)
    const valley = geometry({ ...p, slope: 45, tilt: 45 })
    assert(valley.rays.length > 1 && valley.rays.length < 8)
    for (const r of valley.rays) {
      let length = 0
      const unit = (a, b) => a.map((x, i) => (x - b[i]) / Math.hypot(a[0] - b[0], a[1] - b[1]))
      r.points.slice(1).forEach((b, i) => {
        const a = r.points[i],
          c = r.points[i + 2]
        length += Math.hypot(b[0] - a[0], b[1] - a[1])
        if (!c) return
        const wall = valley.walls.find((w) => Math.abs(b[0] * w.n[0] + b[1] * w.n[1] - w.b) < 1e-6)
        const u = unit(b, a),
          v = unit(c, b)
        near((u[0] + v[0]) * wall.n[0] + (u[1] + v[1]) * wall.n[1], 0)
      })
      near(length, r.length)
    }
  })
  test('impulse reflection arrives at the image-path time, with no feedback', () => {
    const p = { ...base, range: 30, echo: 20, damping: 0, reflect: 50 }
    const c = channel({ ...defaults('gas'), alpha: 0 }),
      rays = reflections(p, c)
    const signal = [Float32Array.of(1), Float32Array.of(1)]
    const y = reflect(signal, rays)
    assert.equal(rays.length, 1)
    const i = Math.round((20 * RATE) / c.speed)
    near(Math.hypot(y[0][i], y[1][i]) / Math.sqrt(2), 0.3)
    assert.equal(peak(y[0].subarray(i + 1)), 0)
    assert.deepEqual(reflections({ ...p, reflect: 0 }, c), [])
  })
  test('vacuum is silent, WAV length and stereo sample rate match', () => {
    const e = clip(0.1, 0.1, 'pressure', 1000)
    e.samples[50] = 1
    const r = render([e], { ...base, medium: 'vacuum', echo: 10 })
    assert.equal(peak(r.listener[0]), 0)
    assert.equal(r.log[0].arrival, null)
    assert(peak(r.source[0]) > 0)
    const file = new DataView(wav(r.listener))
    assert.equal(file.getUint32(24, true), RATE)
    assert.equal(file.getUint16(22, true), 2)
    assert.equal(file.byteLength, r.listener[0].length * 4 + 44)
  })
  test('recipe format excludes unknown studies and out-of-range controls', () => {
    const saved = { version: 1, study: id, parameters: base }
    assert.deepEqual(loadRecipe(saved, id, sources), base)
    assert.throws(() => loadRecipe({ ...saved, study: 'other' }, id, sources))
    for (const range of [0, NaN, '5', -5, 1e10])
      assert.throws(() => loadRecipe({ ...saved, parameters: { ...base, range } }, id, sources))
  })
  test('head turn mirrors the ears and leaves the emitted signal and path unchanged', () => {
    const pulse = clip(0.1, 0.01, 'click', 1000)
    pulse.samples[0] = 1
    let builds = 0
    const run = renderer(() => {
      builds++
      return [pulse]
    }, sources)
    const p = { ...base, range: 1, binaural: 1, yaw: 90 }
    const a = run(p)
    const b = run({ ...p, yaw: -90 })
    const centre = run({ ...p, yaw: 0 })
    const stereo = run({ ...p, binaural: 0 })
    const start = Math.round(a.log[0].arrival * RATE)
    const onset = (samples) => samples.findIndex((x) => Math.abs(x) > 1e-4)
    const difference = (r) => onset(r.listener[1]) - onset(r.listener[0])
    assert.equal(onset(a.listener[0]), start)
    near(difference(a), (RATE * 0.088 * (1 + Math.PI / 2)) / 343, 1)
    assert(difference(run({ ...p, radius: 110 })) > difference(a))
    assert(peak(a.listener[1]) < peak(a.listener[0]))
    assert.deepEqual(a.listener[1], b.listener[0])
    assert.deepEqual(a.listener[0], b.listener[1])
    assert.deepEqual(centre.listener[0], centre.listener[1])
    assert.deepEqual(a.source, stereo.source)
    assert.deepEqual(a.log, stereo.log)
    assert.equal(peak(run({ ...p, medium: 'vacuum' }).listener[0]), 0)
    assert.equal(builds, 1)
    const { binaural, yaw, radius, ...legacy } = base
    const read = (parameters) => loadRecipe({ version: 1, study: id, parameters }, id, sources)
    assert.deepEqual(read(legacy), base)
    assert.deepEqual(read(p), p)
    assert.throws(() => read({ ...p, radius: 0 }))
  })
  test('headphone echoes arrive from the reflecting wall, independently of the direct sound', () => {
    const pulse = clip(0.1, 0.005, 'click', 1000)
    pulse.samples[0] = 1
    const p = { ...base, range: 1, echo: 15, damping: 0, binaural: 1 }
    const a = render([pulse], p)
    const start = Math.round(a.log[0].arrival * RATE)
    const bounce = start + Math.round(a.rays[0].delay * RATE)
    assert.equal(a.listener[0][start], a.listener[1][start])
    assert(a.listener[1][bounce] > 0)
    assert.equal(a.listener[0][bounce], 0)
    assert(peak(a.listener[0].subarray(bounce + 1)) > 0)
  })
  test('all sources generate finite nonzero audio and replay unchanged across media', () => {
    for (const s in sources) {
      const a = generate(recipe(sources, s, 'air')),
        b = generate(recipe(sources, s, 'sea'))
      assert.deepEqual(a, b)
      assert(a.length > 0 && a.every((e) => peak(e.samples) > 0 && Number.isFinite(peak(e.samples))))
    }
  })
}

export function checkMixer(id, sources, generate, presets) {
  const p = recipe(sources, 'nature', 'air')
  const { layers, mixes } = sources.nature
  const roundtrip = (parameters) =>
    assert.deepEqual(loadRecipe({ study: id, version: 1, parameters }, id, sources), parameters)
  test('reference scenes and lab presets save only valid controls', () => {
    for (const mix of Object.values(mixes)) roundtrip({ ...p, ...mix })
    for (const [source, medium, range, custom] of Object.values(presets))
      roundtrip({ ...recipe(sources, source, medium), range, ...custom })
    assert.equal(layers.length, 15)
    assert.deepEqual(
      layers.filter(([k]) => p[k]).map(([k]) => k),
      id === 'sonus' ? ['original', 'plinks', 'leaves'] : ['blackbirds'],
    )
    assert.throws(() =>
      loadRecipe({ study: id, version: 1, parameters: { ...p, solo: 1 << 15 } }, id, sources),
    )
  })
  test('each layer generates stereo audio in isolation with valid markers', () => {
    for (const [index, [key, name]] of layers.entries()) {
      const events = generate({ ...p, [key]: 0.5, solo: 1 << index })
      for (const { samples } of events) {
        const pk = peak(samples)
        assert(pk > 0 && Number.isFinite(pk), key)
      }
      assert(events[0].markers.length > 0)
      assert(
        events[0].markers.every(
          (m) => m.label === name && m.start >= 0 && m.start < 12 && m.hz > 0 && m.duration > 0,
        ),
        key,
      )
    }
  })
  test('solo, mute and gain keep seeded layers aligned, including after a cache miss', () => {
    const settings = { ...p, ...mixes['Forest morning'], solo: 3 }
    const [a, b] = layers
    settings[a[0]] = settings[b[0]] = 0.4
    const both = generate(settings)
    const left = generate({ ...settings, solo: 1 })
    const right = generate({ ...settings, solo: 0, muted: ((1 << layers.length) - 1) ^ 2 })
    for (let ch = 0; ch < 2; ch++)
      for (let n = 0; n < both[ch].samples.length; n += 53)
        near(both[ch].samples[n], left[ch].samples[n] + right[ch].samples[n], 1e-6)
    assert.notDeepEqual(left[0].samples, left[1].samples)
    assert.equal(peak(generate({ ...settings, muted: 3 })[0].samples), 0)
    const other = generate({ ...settings, solo: 1, seed: 123 })
    assert.notDeepEqual(left[0].samples, other[0].samples)
    assert.deepEqual(generate({ ...settings, solo: 1 }), left)
    const output = render(both, { ...settings, range: 1 })
    const headphones = render(both, { ...settings, range: 1, binaural: 1 })
    assert.deepEqual(output.source, headphones.source)
    assert.notDeepEqual(headphones.listener[0], headphones.listener[1])
    assert(peak(headphones.listener[0]) > 0 && peak(headphones.listener[1]) > 0)
    const delay = Math.round(RATE / channel(p).speed)
    for (let ch = 0; ch < 2; ch++)
      for (let i = 500; i < both[ch].samples.length - 500; i += 101)
        near(output.source[ch][i], output.listener[ch][i + delay], 1e-6)
  })
}
