import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkLab, checkMixer } from '../../acoustics/checks.js'
import { recipe } from '../../acoustics/recipe.js'
import { sources, generate, presets } from '../src/sources.js'
checkLab('animalia', sources, generate)
test('caller identities, semitone pitch shifts and timing are independently controlled', () => {
  const p = { ...recipe(sources, 'cricket', 'air'), count: 3, jitter: 0 }
  const list = generate(p)
  assert.equal(new Set(list.map((e) => e.label)).size, 3)
  assert(Math.abs(list[1].start - list[0].start - p.interval) < 1e-6)
  assert(Math.abs(generate({ ...p, shift: 12 })[0].hz - 2 * list[0].hz) <= 1)
  assert.notEqual(generate({ ...p, seed: 3421 })[0].hz, list[0].hz)
})
checkMixer('animalia', sources, generate, presets)
