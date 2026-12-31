import test from 'node:test'
import assert from 'node:assert/strict'
import { createFlow, tradeEdge, sample, width, height, stride } from '../src/flow.js'
import { weather, siteCount } from '../src/weather.js'
import { restore } from '../src/atlas.js'
import { cloud } from '../src/volume.js'

test('flow replay is independent of seeks, restarts, warmup and analytic requests', () => {
  const run = createFlow({ seed: 42 })
  const first = run('fluid', 0)
  const saved = first.data.slice()
  for (let tick = 1; tick <= 33; tick++) {
    run('analytic', tick)
    const field = run('fluid', tick)
    assert.ok(field.steps <= 2)
    if ([7, 8, 23, 24, 25, 31, 32].includes(tick)) {
      const cold = createFlow({ seed: 42 })('fluid', tick)
      assert.deepEqual(field.data, cold.data)
      assert.ok(cold.steps <= 70)
    }
  }
  const far = run('fluid', 4294967295)
  assert.ok(far.steps <= 70 && far.data.every(Number.isFinite))
  assert.deepEqual(run('fluid', 0).data, saved)
  assert.deepEqual(first.data, saved)
  assert.notDeepEqual(run('fluid', 1).data, saved)
  assert.notDeepEqual(createFlow()('fluid', 0).data, saved)
})

test('sphere samples meet across the seam, share both poles and keep winds tangent', () => {
  for (const mode of ['analytic', 'fluid']) {
    const f = createFlow()(mode, 17)
    assert.equal(f.data.length, width * height * stride)
    assert.ok(f.data.every(Number.isFinite))
    const close = (a, b) => a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < 1e-5))
    close(sample(f, 1, 0.32, -1e-10), sample(f, 1, 0.32, 1e-10))
    for (const pole of [-1, 1]) {
      close(sample(f, 0, pole, 0), sample(f, -1e-10, pole, 1e-10))
      const row = pole === 1 ? height - 1 : 0
      for (let i = 0; i < width; i++) {
        const k = (row * width + i) * stride
        close(f.data.subarray(k, k + stride), sample(f, 0, pole, 0))
      }
    }
    const [u, v, w] = sample(f, 3, 4, 5)
    assert.ok(Math.abs(u * 3 + v * 4 + w * 5) < 1e-9)
    assert.throws(() => sample(f, 0, 0, 0))
  }
})

test('same opportunity and seed, different Atmos columns and actual volume', () => {
  const frame = createFlow()
  const sites = (mode) => weather(frame(mode, 64)).sites()
  const a = sites('analytic'),
    b = sites('fluid')
  assert.equal(a.length, siteCount)
  assert.deepEqual(
    a.map((x) => [x.id, x.seed, x.xyz]),
    b.map((x) => [x.id, x.seed, x.xyz]),
  )
  assert.ok(a.some((x, i) => Boolean(x.recipe) !== Boolean(b[i].recipe)))
  assert.ok(a.some((x, i) => x.recipe && b[i].recipe && x.kind !== b[i].kind))
  assert.equal(a[152].kind, 'Forced layer')
  assert.equal(b[152].kind, 'Buoyant tower')
  for (const { recipe, kind } of [a[152], b[152]]) {
    const { seed, params } = restore(recipe)
    const volume = cloud(seed, params, 28)
    assert.equal(volume.state.kind, kind)
    assert.ok(volume.sigma.some((x) => x > 0))
  }
})

test('dry, airless and zero-lift controls stay clear, cooling and shear change cloud types', () => {
  for (const mode of ['analytic', 'fluid'])
    for (const options of [{ humidity: 0 }, { pressure: 0 }, { lift: 0 }]) {
      const f = createFlow(options)(mode, 64)
      if (options.pressure === 0) assert.ok(f.data.every((x) => x === 0) && f.steps === 0)
      assert.ok(
        weather(f)
          .sites()
          .every((x) => !x.recipe && !x.tau && !x.local.cover),
      )
    }
  const towers = (opts) =>
    weather(createFlow(opts)('fluid', 64))
      .sites()
      .filter((s) => s.kind === 'Buoyant tower').length
  const base = towers({})
  assert.ok(towers({ temperature: 10 }) < base && towers({ shear: 0 }) > base)
})

test('field budgets and controls are bounded', () => {
  for (const options of [
    { seed: 1.1 },
    { pressure: 499 },
    { temperature: NaN },
    { humidity: 101 },
    { lift: -1 },
    { shear: 3 },
  ]) {
    assert.throws(() => createFlow(options))
  }
  const run = createFlow()
  for (const tick of [-1, 1.5, Infinity, 2 ** 32]) assert.throws(() => run('fluid', tick))
  assert.throws(() => run('unknown', 1))
})

test('tighter cores move the fast wind inward in an isolated stationary vortex', () => {
  // First centre at seed 1729 with no drift. Measure along its southern radius.
  const lon = 3.3052047792512926,
    lat = 0.5421718304774119
  const peak = (mode, vortexCore) => {
    const f = createFlow({ seed: 1729, jet: 0, eddies: 1, inflow: 0, drift: 0, vortexCore })(mode, 64)
    let speed = 0,
      radius
    for (let degrees = 0; degrees < 40; degrees += 0.25) {
      const b = lat - (degrees * Math.PI) / 180
      const [vx, vy, vz] = sample(f, Math.cos(lon) * Math.cos(b), Math.sin(b), Math.sin(lon) * Math.cos(b))
      const v = Math.hypot(vx, vy, vz)
      if (v > speed) {
        speed = v
        radius = degrees
      }
    }
    return { speed, radius }
  }
  for (const mode of ['analytic', 'fluid']) {
    const broad = peak(mode, 1),
      tight = peak(mode, 0.35)
    assert.ok(tight.radius > 3 && tight.radius < broad.radius / 2)
    assert.ok(tight.speed > broad.speed * 0.75 && tight.speed < broad.speed * 1.1)
  }
  for (const vortexCore of [0, 1.1, NaN]) assert.throws(() => createFlow({ vortexCore }))
})

test('latitude rings can oppose or overtake each other and exchange momentum on a bounded seek', () => {
  const p = { jets: 'rings', seed: 1729, eddies: 0, bands: 5, radiusKm: 70000 }
  const run = createFlow({ ...p, ringExchange: 0 })
  const a = run('fluid', 64)
  const speeds = []
  for (let row = 8; row < height - 8; row++) speeds.push(a.data[row * width * stride + 2])
  assert.ok(Math.max(...speeds) > 100 && Math.min(...speeds) < -100)
  assert.notDeepEqual(a.data, createFlow({ ...p, ringExchange: 1 })('fluid', 64).data)
  for (const tick of [1000001, 0xffffffff]) {
    const far = run('fluid', tick)
    assert.ok(far.steps <= 70 && far.data.every(Number.isFinite))
  }
  assert.deepEqual(run('fluid', 64).data, a.data)
  assert.throws(() => createFlow({ ...p, ringExchange: 1.1 }))
})

test('surface trades oppose the westerlies and widen as rotation slows', () => {
  const p = { jets: 'trades', eddies: 0, dayHours: 24, radiusKm: 6371 }
  assert.equal(tradeEdge(p), 30)
  assert.ok(tradeEdge({ ...p, dayHours: 48 }) > 30)
  assert.ok(tradeEdge({ ...p, radiusKm: 12000 }) < 30)
  const east = (field, degrees) => {
    const a = (degrees * Math.PI) / 180
    return sample(field, Math.cos(a), Math.sin(a), 0)[2]
  }
  for (const mode of ['analytic', 'fluid']) {
    const f = createFlow(p)(mode, 64)
    for (const sign of [-1, 1]) {
      assert.ok(east(f, sign * 15) < 0)
      assert.ok(east(f, sign * 45) > 0)
      assert.ok(east(f, sign * 75) < 0)
    }
    assert.ok(east(createFlow({ ...p, dayHours: 56 })(mode, 64), 36) < 0)
    assert.ok(Math.abs(east(createFlow({ ...p, counterflow: 0 })(mode, 64), 12)) < 0.01)
  }
})
