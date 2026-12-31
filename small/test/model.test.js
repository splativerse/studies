import test from 'node:test'
import assert from 'node:assert/strict'
import { stride, tau } from '../../atlas/field.js'
import {
  examples,
  orbit,
  stock,
  periodHours,
  profile,
  ringField,
  layoutAt,
  radialBins,
  sectorCount,
} from '../src/model.js'
import { varyBands, ringFrame, configurations } from '../src/bands.js'
import { project } from '../src/rings.js'
const p = examples['Ice bands']
// A pre-layout recipe retains its original two fixed divisions.
const legacy = { ...p, bandCount: undefined, moonCount: undefined, width: 1.08, inner: 1.18, gap: 0.06 }
const near = (v, expected, tolerance = 1e-6) =>
  assert.ok(Math.abs(v - expected) < tolerance, v + ' vs ' + expected)
test('solar orbit separates heating, source material and open or bound motion', () => {
  const distant = examples['Oort cloud']
  near(orbit(distant).distance, 19999)
  assert.equal(orbit(distant).activity, 0)
  const close = orbit({ ...distant, position: 0 })
  near(close.distance, 1)
  assert.ok(close.activity > 0)
  assert.equal(orbit(examples.Visitor).path, 'Hyperbolic')
  assert.equal(orbit(examples.Visitor).activity, 0)
  for (const e of [0, 0.7, 1, 1.2, 2]) {
    const a = orbit({ ...distant, e })
    assert.ok(Number.isFinite(a.distance) && a.distance >= 1)
    near(a.distance, orbit({ ...distant, e, position: -100 }).distance)
  }
})
test('secular supply and loss do not depend on orbital phase', () => {
  near(stock({ ...p, age: 0 }).stock, 1)
  near(stock({ ...p, age: p.life }).stock, Math.exp(-1))
  near(stock({ ...p, feed: 1 / p.life, hours: 25 }).stock, 1)
  near(stock({ ...p, feed: 0.1, age: 500, life: 2 }).stock, 0.2)
  assert.ok(periodHours(p.inner, p.density) < periodHours(p.inner + p.width, p.density))
})
test('legacy sectors orbit differentially, retain weight and seek exactly', () => {
  const p = legacy
  const a = profile(p, 1729),
    b = profile({ ...p, hours: 8 }, 1729)
  assert.notDeepEqual(a, profile(p, 983))
  assert.deepEqual(a, profile(p, 1729))
  assert.ok(b[0].phase - a[0].phase > b.at(-1).phase - a.at(-1).phase)
  const x = ringField(p, a),
    y = ringField(p, b)
  for (let i = 0; i < x.length; i += stride) {
    near(Math.hypot(x[i], x[i + 2]), Math.hypot(y[i], y[i + 2]))
    assert.equal(x[i + 9], y[i + 9])
    assert.ok(x[i + 3] * x[i + 8] > x[i + 5] ** 2)
  }
})
test('annular area integral survives sampling budget, phase and projection', () => {
  for (const [state, seed] of [
    [p, 1729],
    [examples['Dust veil'], 91],
    [{ ...examples['Broken arcs'], hours: 17 }, 54],
  ]) {
    const bands = profile(state, seed),
      integral = bands.reduce((v, b) => v + tau * b.r * b.dr * b.depth, 0)
    for (const sectors of [80, 144]) {
      const rows = ringField(state, bands, sectors)
      let sum = 0
      for (let i = 9; i < rows.length; i += stride) sum += rows[i]
      near(sum, integral)
      for (const angle of [1, 21, 90]) {
        const a = (Math.PI * angle) / 180
        const { depth } = project(rows, 512, 512, 76, Math.sin(a), Math.cos(a), false)
        near(depth.reduce((a, b) => a + b, 0) / 76 ** 2 / integral, 1, 0.002)
      }
    }
  }
})
test('original main gap stays clear in the face-on projection', () => {
  const p = legacy
  const rows = ringField(p, profile(p, 1729))
  const { depth } = project(rows, 1024, 1024, 200, 1, 0, false)
  const sample = (u) => depth[512 * 1024 + 512 + Math.round((p.inner + p.width * u) * 200)]
  assert.ok(sample(0.67) < 0.005)
  assert.ok(sample(0.56) > 0.3)
})
test('seeds span one to twenty belts at the same sample budget', () => {
  const counts = new Set()
  for (let seed = 1; seed <= 500; seed++) {
    const v = varyBands(seed)
    assert.deepEqual(v, varyBands(seed))
    const q = { ...p, ...v },
      layout = layoutAt(q, seed)
    counts.add(v.bandCount)
    assert.equal(layout.gaps.length, v.bandCount - 1)
    assert.equal(layout.moons.length, v.moonCount)
    assert.equal(layout.depths.length, radialBins)
    let start = 0
    for (const gap of layout.gaps) {
      assert.ok(gap.start - start >= 3 && gap.end - gap.start >= 2)
      assert.ok(layout.depths.slice(start, gap.start).every((d) => d > 0))
      assert.ok(layout.depths.slice(gap.start, gap.end).every((d) => d === 0))
      start = gap.end
    }
    assert.ok(radialBins - start >= 3 && layout.depths.slice(start).every((d) => d > 0))
  }
  assert.equal(counts.size, 20)
})
test('moon positions replay, clear the ring and return after one period', () => {
  const initial = layoutAt(p, 1729)
  assert.equal(initial.moons.length, 2)
  const rows = ringField(p, profile(p, 1729))
  const { depth } = project(rows, 1024, 1024, 200, 1, 0, false)
  for (const moon of initial.moons) {
    assert.ok(moon.radius > 0 && moon.radius < moon.width / 2)
    const pixel = (512 + Math.round(200 * moon.z)) * 1024 + 512 + Math.round(200 * moon.x)
    assert.ok(depth[pixel] < 0.005)
    const next = layoutAt({ ...p, hours: moon.period }, 1729).moons.find((m) => m.index === moon.index)
    near(next.x, moon.x)
    near(next.z, moon.z)
  }
  assert.deepEqual(layoutAt(p, 1729), initial)
})
test('moons only disturb adjacent edges and redistribute extinction without adding material', () => {
  const q = { ...p, contrast: 1, hours: 13.5 }
  const bands = profile(q, 1729)
  const clear = profile({ ...q, moonCount: 0 }, 1729)
  const rows = ringField(q, bands)
  assert.equal(rows.length, radialBins * sectorCount * stride)
  const edges = new Set(layoutAt(q, 1729).moons.flatMap((g) => [g.start - 1, g.end]))
  for (const [i, b] of bands.entries()) {
    if (!edges.has(i)) assert.deepEqual(b, clear[i])
    else assert.notEqual(b.wake, null)
    let total = 0
    for (let j = 0; j < sectorCount; j++) {
      const weight = rows[(i * sectorCount + j) * stride + 9]
      assert.ok(weight >= 0)
      total += weight
    }
    near(total, clear[i].depth * tau * b.r * b.dr, 1e-7)
  }
})

test('all ring families keep the exported field and gap moons in the same tilted plane', () => {
  for (const config of configurations) {
    const varied = varyBands(1729, config)
    assert.deepEqual(varied, varyBands(1729, config))
    const q = { ...p, ...varied },
      frame = ringFrame(q),
      bands = profile(q, 1729)
    const {
      normal: [nx, ny, nz],
    } = frame
    near(ny, Math.cos((q.inclination * Math.PI) / 180))
    near(Math.hypot(nx, ny, nz), 1)
    const rows = ringField(q, bands)
    for (let j = 0; j < rows.length; j += stride * 23) {
      const [x, y, z, xx, xy, xz, yy, yz, zz] = rows.subarray(j, j + 9)
      near(nx * x + ny * y + nz * z, 0)
      near(Math.hypot(x, y, z), bands[Math.floor(j / (stride * sectorCount))].r)
      // The plane normal must be an eigenvector of the rotated covariance.
      near(xx * nx + xy * ny + xz * nz, nx * q.thickness ** 2, 1e-8)
      near(xy * nx + yy * ny + yz * nz, ny * q.thickness ** 2, 1e-8)
      near(xz * nx + yz * ny + zz * nz, nz * q.thickness ** 2, 1e-8)
    }
    for (const { x, y, z, r } of layoutAt(q, 1729).moons) {
      near(Math.hypot(x, y, z), r)
      near(nx * x + ny * y + nz * z, 0)
    }
  }
})
test('camera latitude never changes the exported field and oblique projection conserves extinction', () => {
  const q = { ...p, node: 67, inclination: 123 }
  const bands = profile(q, 927)
  const rows = ringField(q, bands)
  assert.deepEqual(rows, ringField({ ...q, opening: -65 }, bands))
  const integral = bands.reduce((v, b) => v + tau * b.r * b.dr * b.depth, 0)
  for (const angle of [0, 0.4, -1.2]) {
    const { depth } = project(rows, 512, 512, 76, Math.sin(angle), Math.cos(angle), false)
    near(depth.reduce((x, y) => x + y, 0) / 76 ** 2 / integral, 1, 0.002)
  }
})
