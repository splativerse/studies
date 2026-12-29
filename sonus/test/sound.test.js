import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkLab, checkMixer } from '../../acoustics/checks.js'
import { recipe } from '../../acoustics/recipe.js'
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
import { renderer } from '../../acoustics/render.js'
import { peak } from '../../acoustics/dsp.js'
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
