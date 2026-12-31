import test from 'node:test'
import assert from 'node:assert/strict'
import { createFlow, width, height, gridPoint, stride } from '../src/flow.js'
import { projector, weights } from '../src/projection.js'

test('preserve tilted solid rotation, reject a gradient, and leave tracers alone', () => {
  assert.ok(Math.abs(weights.reduce((a, b) => a + b) - 1) < 1e-12)
  const input = new Float64Array(5 * width * height),
    rot = input.slice()
  for (let i = 0; i < width * height; i++) {
    const [x, y, z] = gridPoint(i)
    // omega cross n plus the tangential gradient of x*z.
    const vx = y + 2 * z,
      vy = -x - z,
      vz = y - 2 * x
    rot.set([vx, vy, vz, 1, 2], i * 5)
    input.set([vx + z - 2 * x * x * z, vy - 2 * x * z * y, vz + x - 2 * x * z * z, 1, 2], i * 5)
  }
  for (const project of [false, true]) {
    const out = input.slice()
    projector({ project, viscosity: 0 })(out)
    const expected = project ? rot : input
    assert.ok(out.every((v, i) => Math.abs(v - expected[i]) < 1e-11))
  }
})
test('projecting twice without diffusion has no further effect', () => {
  const a = Float64Array.from({ length: width * height * 5 }, (_, i) => Math.sin(i / 17))
  const solve = projector({ viscosity: 0 })
  solve(a)
  const b = a.slice()
  solve(b)
  assert.ok(b.every((v, i) => Math.abs(v - a[i]) < 1e-11))
})
test('overlap, replay, distant seek and no-air control', () => {
  const flow = createFlow({ seed: 43, jets: 'rings' }, projector())
  const initial = flow('fluid', 23)
  const next = flow('fluid', 24)
  assert.deepEqual(next.data, createFlow({ seed: 43, jets: 'rings' }, projector())('fluid', 24).data)
  assert.ok(flow('fluid', 1000000).data.every(Number.isFinite))
  assert.deepEqual(initial.data, flow('fluid', 23).data)
  assert.ok(createFlow({ pressure: 0 }, projector())('fluid', 42).data.every((x) => !x))
})

test('partial projection damps divergence, leaving analytic winds and dry controls intact', () => {
  const options = { seed: 502, jets: 'trades', radiusKm: 4100 }
  const control = createFlow(options)
  const mix = createFlow({ ...options, projectionPct: 12, eddyPct: 50 })
  const full = createFlow({ ...options, projectionPct: 100 })
  const sum = (f) => f.data.reduce((s, v, i) => (i % stride === 5 ? s + v * v : s), 0)
  const original = control('fluid', 72)
  const partly = mix('fluid', 72)
  const projected = full('fluid', 72)
  assert.ok(sum(projected) < sum(partly) && sum(partly) < sum(original))
  assert.deepEqual(projected.data, createFlow(options, projector())('fluid', 72).data)
  assert.deepEqual(mix('analytic', 72).data, control('analytic', 72).data)
  assert.deepEqual(createFlow({ ...options, eddyPct: 100 })('fluid', 72).data, original.data)
  assert.equal(createFlow({ pressure: 0, projectionPct: 100 })('fluid', 64).steps, 0)
  for (const key of ['projectionPct', 'eddyPct'])
    for (const v of [NaN, 101, -1]) assert.throws(() => createFlow({ [key]: v }), new RegExp(key))
})
