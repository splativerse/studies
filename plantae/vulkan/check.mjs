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
    const totalLeaves = js.leaves.length + js.shed.leaves.length + (js.condition.pending ?? 0)
    assert.equal(vk.live + vk.shed + vk.pending, totalLeaves)
    assert(Math.abs(vk.live - js.leaves.length) <= 0.02 * totalLeaves)
  })

test('before bud break the bare branches match the JavaScript height and overhead span', () => {
  for (const seed of [42, 1729]) {
    const opts = { preset: 'Spring renewal', seed, set: ['regrowth=0', 'bloom=0'], azimuth: 0, elevation: 90 }
    const js = grow(seed, recipe(opts).p)
    const vk = run(opts)
    // The preview fits the stem rings with a radius of padding and 12% margin.
    const nodes = js.axes.flatMap((a) => a.pts.map((p, i) => ({ p, r: a.radii[i] })))
    const span = (axis) =>
      Math.max(...nodes.map(({ p, r }) => p[axis] + r)) - Math.min(...nodes.map(({ p, r }) => p[axis] - r))
    const height = Math.max(...nodes.map(({ p }) => p.y))
    // Allow a millimetre for the tiny caps at the foot and tip of the trunk.
    assert(Math.abs(vk.heightM - height) < 0.001)
    assert(Math.abs(vk.viewM / 1.12 - Math.max(span('x'), span('z'))) < 0.001)
  }
})

test('mature leaf flush and flowering follow the same seeded sites as JavaScript', () => {
  for (const set of [['regrowth=0'], ['bloom=0'], ['regrowth=35', 'bloom=42'], ['orbit=0'], ['orbit=270']]) {
    const opts = { preset: 'Spring renewal', seed: 1729, set }
    const js = grow(opts.seed, recipe(opts).p)
    const vk = run(opts)
    assert.equal(vk.axes, js.axes.length)
    assert.equal(vk.live, js.leaves.length)
    assert.equal(vk.shed, js.shed.leaves.length)
    assert.equal(vk.pending, js.condition.pending)
    assert.equal(vk.organs, js.organs.length)
  }
})

test('partial regrowth preserves evergreen sites across foliage types', () => {
  for (const preset of [
    'Pinnate fern',
    'Cushion plant',
    'Desert rosette',
    'Fan palm',
    'Kelp bed',
    'Open pine',
    'Meadow blooms',
  ]) {
    const opts = { preset, seed: 171, set: ['deciduous=70', 'regrowth=37', 'bloom=42'] }
    const js = grow(opts.seed, recipe(opts).p)
    const vk = run(opts)
    assert(js.condition.pending > 0 && js.leaves.length > 0)
    assert.deepEqual(
      [vk.live, vk.pending, vk.shed, vk.organs],
      [js.leaves.length, js.condition.pending, js.shed.leaves.length, js.organs.length],
      preset,
    )
  }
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
