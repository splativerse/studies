import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkLab } from '../../acoustics/checks.js'
import { recipe } from '../../acoustics/recipe.js'
import { sources, generate } from '../src/sources.js'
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
