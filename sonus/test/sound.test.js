import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkLab, checkMixer } from '../../acoustics/checks.js'
import { recipe, loadRecipe } from '../../acoustics/recipe.js'
import { sources, generate, presets } from '../src/sources.js'
checkLab('sonus', sources, generate)
test('Beach layers and reversible peel use independent spatial paths', () => {
  const p = recipe(sources, 'surf', 'air')
  const a = generate(p)
  assert.equal(new Set(a.map((e) => e.label)).size, 4)
  function first(angle, x) {
    return generate({ ...p, angle }).find((e) => e.label === 'Outer bar' && e.x === x && e.start > 2).start
  }
  assert(first(10, 32) > first(10, -32))
  assert(first(-10, 32) < first(-10, -32))
  assert.notDeepEqual(generate({ ...p, seed: 3 })[0].samples.slice(0, 15), a[0].samples.slice(0, 15))
})
import { prepare, renderer } from '../../acoustics/render.js'
import { peak, RATE } from '../../acoustics/dsp.js'
test('walls reuse the direct field and never transfer, truncate or renormalize its cached samples', () => {
  const p = recipe(sources, 'pulse', 'air')
  let count = 0
  const run = renderer((x) => {
    count++
    return generate(x)
  }, sources)
  const a = run(p),
    b = run({ ...p, echo: 65, slope: 25 })
  assert.deepEqual(a.source, b.source)
  assert(b.rays.length === 1)
  assert(b.listener[0].length > a.listener[0].length)
  assert(peak(b.listener[0]) < 1)
  assert.deepEqual(run(p).listener, a.listener)
  assert.deepEqual(run({ ...p, temperature: 40 }).source, a.source)
  assert.equal(count, 1)
  run({ ...p, frequency: 2200 })
  assert.equal(count, 2)
})
checkMixer('sonus', sources, generate, presets)
import { channel, defaults } from '../../acoustics/physics.js'
test('planetary weather separates the airborne signal from the liquid probes', () => {
  assert.deepEqual(presets['Martian wind'].slice(0, 2), ['wind', 'mars'])
  assert.deepEqual(presets['Titan rain'].slice(0, 2), ['drizzle', 'titan'])
  assert.deepEqual(presets['Jupiter hail'].slice(0, 2), ['hail', 'jupiter'])
  assert(channel(defaults('titan')).speed < 205)
  assert(channel(defaults('jupiter')).speed > 950)
})
test('liquid fits match independent CoolProp and GSW points and respond to pressure', () => {
  for (const [id, reference] of [
    ['methane', 1507.93359],
    ['ammonia', 1781.50351],
    ['deep', 1594.55406],
  ]) {
    const p = defaults(id)
    const c = channel(p)
    assert(Math.abs(c.speed - reference) < 0.05)
    assert(channel({ ...p, pressure: p.pressure + 1 }).speed > c.speed)
    assert.equal(c.absorption(1000), 0)
    assert.equal(channel({ ...p, alpha: 0.25 }).absorption(2000), 0.001)
  }
})

test('a filtered lightning segment starts from silence at its arrival in either monitor mode', () => {
  const p = { ...recipe(sources, 'thunder', 'air'), range: 1200 }
  const [first] = generate(p)
  for (const binaural of [0, 1]) {
    const { direct, log } = prepare([first], { ...p, binaural })
    const onset = Math.round(log[0].arrival * RATE)
    for (const samples of direct) {
      assert.equal(peak(samples.subarray(0, onset + 1)), 0)
      assert(peak(samples.subarray(onset, onset + 96)) > 0)
    }
  }
})

test('one flash produces a short clap or a long roll by flight time alone', () => {
  const run = renderer(generate, sources)
  function preset(name, seed = 1729) {
    const [source, medium, range, custom] = presets[name]
    return { ...recipe(sources, source, medium, seed), range, ...custom, binaural: 1 }
  }
  function check(p) {
    const result = run(p)
    const c = channel(p)
    const arrivals = result.log.map((e) => {
      assert.equal(e.start, 0.6)
      assert.equal(e.distance, Math.hypot(p.range + e.z, e.x, e.y))
      assert.equal(e.arrival, e.start + e.distance / c.speed)
      return e.arrival
    })
    const first = Math.min(...arrivals), last = Math.max(...arrivals)
    const samples = result.listener[0]
    assert.equal(peak(samples.subarray(0, Math.round(first * RATE))), 0)
    assert(peak(samples.subarray(Math.round(last * RATE))) > 0)
    assert(result.duration > last + 0.95)
    return last - first
  }
  const short = preset('Short bolt')
  const cloud = preset('In-cloud roll')
  assert(check(short) < 0.1)
  const span = check(cloud)
  assert(span > 5)
  const roll = run(cloud)
  // Each filtered segment used to start with a sharp step. Also check
  // the full sum so that a fix cannot simply delay the clicks.
  for (const samples of roll.listener) {
    let step = 0
    for (let i = 1; i < samples.length; i++) step = Math.max(step, Math.abs(samples[i] - samples[i - 1]))
    assert(step < 0.06 * peak(samples))
  }
  const early = run({ ...cloud, focus: 18 })
  assert.deepEqual(roll.log, early.log)
  const energy = (take, start) =>
    take.listener[0].subarray(start * RATE, (start + 2) * RATE).reduce((sum, v) => sum + v * v, 0)
  assert(energy(roll, 8) > 4 * energy(roll, 4))
  assert(energy(early, 4) > 4 * energy(early, 8))
  assert(check({ ...cloud, temperature: -20 }) > span)
  assert(check(preset('In-cloud roll', 76)) > 3)
  const { altitude, incline, focus, ...legacy } = short
  assert.deepEqual(loadRecipe({ study: 'sonus', version: 1, parameters: legacy }, 'sonus', sources), short)
})
