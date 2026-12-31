import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { grow } from '../src/grow.js'
import { studies } from '../src/model.js'
import { render, recipe } from './study.mjs'

const preview = fileURLToPath(new URL('build/check.png', import.meta.url))
const run = (opts) => render({ preview, size: 128, seed: 42, ...opts })

for (const preset of Object.keys(studies))
  test(preset, () => {
    const js = grow(42, recipe({ seed: 42, preset }).p)
    const vk = run({ preset })
    assert(vk.records > 0 && vk.verticesPerPass > 0 && vk.viewM > 0)
    assert(Math.abs(vk.reachM - js.env.reach) < 0.0001 * js.env.reach)
    const total = js.axes.length + js.shed.axes.length
    if (js.mat) assert(Math.abs(total - vk.axes) < 0.05 * total)
    else assert.equal(vk.axes, total)
    assert.equal(vk.live + vk.shed, js.leaves.length + js.shed.leaves.length)
    assert(Math.abs(vk.live - js.leaves.length) <= 0.02 * (vk.live + vk.shed))
  })

test('founder poses preserve the draw and reduce active blade records', () => {
  const options = {
    preset: 'Prairie grass',
    set: ['mode=Stand', 'grassDensity=70', 'reproduction=Seed heads'],
  }
  const a = run(options),
    b = run({ ...options, regrow: true })
  assert.equal(a.organs, 53)
  assert.equal(a.poseRecords, 107)
  assert.equal(a.bladeRecords, 1856)
  assert.equal(a.drawnBlades, 22048)
  assert.equal(a.drawnBlades, b.bladeRecords)
  assert.equal(a.verticesPerPass, b.verticesPerPass)
  assert.equal(a.plants, b.plants)
})

test('detritus stocks balance across a second seed', () => {
  const { poolsM3 } = run({ preset: 'Open pine', seed: 171, set: ['years=30'] })
  assert(poolsM3.some((x) => x.surface > 0))
  for (const { initial, annual, surface, buried, decayed } of poolsM3) {
    const input = initial + 30 * annual
    assert(Math.abs(input - surface - buried - decayed) <= 0.0001 * input)
  }
})
