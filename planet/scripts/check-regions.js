// Generate two independent procedural coasts. One finite solve spans all
// owners, including those beyond the centre chart's eight-sample halo.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { png } from '../../atmos/src/packet.js'
import { preset } from '../src/model.js'
import { tileSource } from '../src/tiles.js'
import { visit } from '../src/registered-grid.js'
import { drainage, fans } from './diffusion/drainage.js'
import { registeredRegion } from './diffusion/registered.js'
import { ownership } from './diffusion/ownership.js'

const n = 257, centre = 128
const out = process.argv[2]
if (!out) throw Error('Supply an output directory')
mkdirSync(out, { recursive: true })
const reverse = process.argv.includes('--reverse')
const staggered = process.argv.includes('--staggered')
const cores = [], frames = []
for (const [row, south] of [0, 86, 171].entries())
  for (const [col, east] of [0, 86, 171].entries()) {
    const width = col === 1 ? 85 : 86, height = row === 1 ? 85 : 86
    const id = row * 3 + col
    cores.push({ id, east, south, width, height })
    const x = Math.max(0, east - 8), y = Math.max(0, south - 8)
    const w = Math.min(n, east + width + 8) - x, h = Math.min(n, south + height + 8) - y
    frames.push(id % 2
      ? { east: x + w - 1, south: y, width: h, height: w, turn: 1 }
      : { east: x, south: y, width: w, height: h, turn: 0 })
  }
if (reverse) {
  cores.reverse()
  frames.reverse()
}

// Keep the first equatorial shore encountered eastward from longitude 0.
// Tangent axes are fixed once per guide. Every edit uses that origin.
function guide(landSeed, radiusKm) {
  const source = tileSource({ ...preset('Snow line'), landSeed, radiusKm, geology: 'plates', detailPct: 80 })
  const wet = (a) => source.ground([Math.sin(a), 0, Math.cos(a)]) <= 0
  const initial = wet(0)
  let right = 0
  while (right < 360 && wet(right * Math.PI / 180) === initial) right++
  if (right === 360) throw Error('No equatorial shore')
  let left = right - 1
  for (let step = 0; step < 30; step++) {
    const mid = (left + right) / 2
    if (wet(mid * Math.PI / 180) === initial) left = mid
    else right = mid
  }
  const angle = right * Math.PI / 180
  const scale = 90 / source.radiusM
  const groundM = Float32Array.from({ length: n * n }, (_, i) => {
    const x = (i % n - centre) * scale, y = (centre - Math.floor(i / n)) * scale
    const r = Math.hypot(1, x, y)
    return source.ground([(Math.sin(angle) + x * Math.cos(angle)) / r, y / r,
      (Math.cos(angle) - x * Math.sin(angle)) / r])
  })
  assert.ok(groundM.some((v) => v > 0) && groundM.some((v) => v < 0))
  const charts = frames.map((frame) => {
    const data = new Float32Array(frame.width * frame.height)
    visit(n, frame, (i, j) => { data[j] = groundM[i] })
    return { ...frame, groundM: data, referenceM: new Float32Array(data.length) }
  })
  return { groundM, charts, longitude: right, terrain: source.terrainId }
}

// Shift the break smoothly across strike. The envelope stays continuous
// between ridges and leaves the same unbroken cross-section for measurement.
function gapCentre(u, spacing, seed) {
  if (!staggered) return -18
  const phase = 2.1 * u / spacing + (seed % 17) * 0.37
  return -26 + 21 * Math.sin(phase) + 7 * Math.sin(phase * 0.53)
}

function edit(kind, shift, spacing, seed) {
  return (x, y) => {
    const v = y - centre, u = x - centre - shift - 9 * Math.sin(v / 42)
    const taper = Math.max(0, 1 - (v / 120) ** 2) ** 2
    if (kind === 'fold') {
      const gap = Math.min(1, Math.max(0, (Math.abs(v - gapCentre(u, spacing, seed)) - 6) / 18))
      return 150 * Math.cos(2 * Math.PI * u / spacing) * taper *
        Math.max(0, 1 - (u / 84) ** 2) ** 2 * gap ** 2 * (3 - 2 * gap)
    }
    if (kind === 'valley') return -80 * taper * Math.max(0, 1 - (u / 20) ** 2) ** 2
    if (kind === 'deposit') {
      const t = (v + 62) / 148
      if (t <= 0 || t >= 1) return 0
      return 35 * Math.sin(Math.PI * t) ** 2 * Math.max(0, 1 - (u / (12 + 52 * t)) ** 2) ** 2
    }
    return 0
  }
}

// Reference uses one flat raster, including headwaters and all downstream
// samples. Check both ends of each link, even when a river reenters a core.
function check(ground, seed, offset) {
  const got = registeredRegion(n, ground.charts, seed, offset)
  const raw = ground.groundM.map((v, i) => v + offset(i % n, Math.floor(i / n)))
  const flow = drainage(raw, n)
  const { weight, streams } = fans(raw, n, flow, seed)
  assert.deepEqual(got.raw, raw)
  for (const key of ['receiver', 'areaM2', 'spillM', 'mouths']) assert.deepEqual(got[key], flow[key])
  assert.deepEqual(got.weight, weight)
  assert.deepEqual(got.streams, streams)
  const height = raw.map((h, i) => h - 6 * weight[i] * Math.tanh(h / 30))
  assert.deepEqual(got.heightM, height)
  const wet = Uint8Array.from(height, (v) => Number(v <= 0))
  assert.deepEqual(got.wet, wet)
  for (let i = 0; i < wet.length; i++) {
    const x = i % n
    const contact = (x > 0 && wet[i - 1] !== wet[i]) || (x + 1 < n && wet[i + 1] !== wet[i]) ||
      (i >= n && wet[i - n] !== wet[i]) || (i + n < wet.length && wet[i + n] !== wet[i])
    assert.equal(got.contact[i], Number(contact))
  }
  const { transfers, totals } = ownership(n, got, cores)
  for (const t of transfers) {
    assert.equal(t.next, flow.receiver[t.i])
    assert.equal(t.areaM2, flow.areaM2[t.i])
  }
  const hash = createHash('sha256')
  for (const a of [raw, flow.receiver, flow.areaM2, flow.spillM, weight, streams, height, wet, got.contact, got.unresolved])
    hash.update(a)
  hash.update(JSON.stringify(transfers))
  return { got, digest: hash.digest('hex'), crossings: transfers.length, totals }
}

function shade(grid, pixels, row, col) {
  const h = grid.heightM
  for (let i = 0; i < h.length; i++) {
    const x = i % n, y = Math.floor(i / n)
    const dx = (h[x < n - 1 ? i + 1 : i] - h[x ? i - 1 : i]) / 45
    const dy = (h[y < n - 1 ? i + n : i] - h[y ? i - n : i]) / 45
    const light = Math.max(0, (0.55 + 0.62 * dx + 0.56 * dy) / Math.hypot(dx, dy, 1))
    const v = 36 + 210 * light
    const color = grid.wet[i] ? [v * 0.25, v * 0.54, v * 0.7] : [v, v * 0.96, v * 0.86]
    pixels.set([...color, 255], 4 * ((row * n + y) * 4 * n + col * n + x))
  }
}

const changes = (a, b) => a.reduce((s, v, i) => s + Number(v !== b[i]), 0)
function review(got, baseline, kind, spacing, seed, shift) {
  const delta = (i) => got.raw[i] - baseline.raw[i]
  let maxGrade = 0, outsideShelfChanges = 0
  const crossings = []
  for (let i = 0; i < got.raw.length; i++) {
    const x = i % n, y = Math.floor(i / n)
    if (!delta(i) && got.heightM[i] !== baseline.heightM[i]) outsideShelfChanges++
    // Leave the surrounding terrain and the outside slope stencil untouched.
    if (x < 2 || y < 2 || x >= n - 2 || y >= n - 2) assert.equal(delta(i), 0)
    if (x && y && x < n - 1 && y < n - 1)
      maxGrade = Math.max(maxGrade,
        Math.hypot(delta(i + 1) - delta(i - 1), delta(i + n) - delta(i - n)) / 180)
    if (kind !== 'fold') continue
    const v = y - centre
    const u = x - centre - shift - 9 * Math.sin(v / 42)
    if (Math.abs(v - gapCentre(u, spacing, seed)) <= 6 || Math.abs(v) >= 120 || Math.abs(u) >= 84)
      assert.equal(delta(i), 0)
    if (y === centre + 20 && x && delta(i - 1) < 0 && delta(i) >= 0 && delta(i + 1) > 0)
      crossings.push(x - delta(i) / (delta(i) - delta(i - 1)))
  }
  const intervalsM = crossings.slice(1).map((x, i) => 90 * (x - crossings[i]))
  if (kind === 'fold') {
    assert.ok(intervalsM.length > 0)
    for (const metres of intervalsM) assert.ok(Math.abs(metres - spacing * 90) < 90)
  }
  return { maxGrade, intervalsM, outsideShelfChanges }
}
const pixels = new Uint8Array((4 * n) ** 2 * 4)
const report = []
for (const [index, [seed, radiusKm, spacing]] of [[704, 6371, 40], [9354, 4600, 60]].entries()) {
  const ground = guide(seed, radiusKm)
  const cases = []
  let baseline
  for (const shift of [0, 32]) {
    for (const [col, kind] of ['original', 'fold', 'valley', 'deposit'].entries()) {
      const { got, ...result } = check(ground, seed, edit(kind, shift, spacing, seed))
      baseline ??= got
      if (kind === 'original') assert.deepEqual(got, baseline)
      const measurements = review(got, baseline, kind, spacing, seed, shift)
      const changed = {}
      for (const field of ['raw', 'receiver', 'weight', 'wet', 'contact'])
        changed[field] = changes(got[field], baseline[field])
      if (col) assert.ok(changed.raw > 0 && changed.receiver > 0)
      if (shift && col) assert.notEqual(result.digest, cases[col].digest)
      shade(got, pixels, 2 * index + Number(shift > 0), col)
      cases.push({ kind, shift, ...result, changed, measurements })
      console.log(seed, kind, shift, result.crossings, Object.values(changed).join('/'),
        measurements.maxGrade.toFixed(3), measurements.intervalsM.map(Math.round), measurements.outsideShelfChanges)
    }
  }
  report.push({ ...(staggered ? { gap: 'staggered-v1' } : {}), seed, radiusKm, spacingM: spacing * 90, longitude: ground.longitude, terrain: ground.terrain, cases })
}
writeFileSync(join(out, 'comparison.png'), png(pixels, 4 * n))
writeFileSync(join(out, 'regions.json'), JSON.stringify(report, null, 2) + '\n')
