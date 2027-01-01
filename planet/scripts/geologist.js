// Run with node scripts/geologist.js --out <directory>. One controlled
// feature crosses the +Y / +X cube seam. Every page samples its own face.
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { png } from '../../atmos/src/packet.js'
import { direction } from '../src/cube.js'
import { impacts } from '../src/impacts.js'
import { landformDefaults } from '../src/landforms.js'
import { readRim } from '../src/rim-reader.js'

const n = 257,
  N = 20000,
  host = 5000
const hash = (a) => createHash('sha256').update(a).digest('hex')
const version = 'geologist-rim-v1'
const descriptions = { 'worn rim': 65, 'fresh rim': 0 }

export function basin({ phrase, seed = 1, radiusM = 1737400, dry = false, name = 'A', extreme = false }) {
  if (typeof phrase !== 'string' || !Object.hasOwn(descriptions, phrase)) throw Error('Unsupported phrase')
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff || !Number.isFinite(radiusM) || radiusM <= 0)
    throw Error('Invalid body')
  const make = (wearPct) =>
    impacts(
      {
        ...landformDefaults,
        landSeed: seed,
        peakKm: 5,
        impactDensity: 1,
        wearPct,
        postImpactPct: extreme ? wearPct : wearPct * 0.5,
        medium: dry ? 'none' : 'water',
        coverage: dry ? 0 : 25,
      },
      radiusM,
      () => host,
      () => ({ host, coverM: 0 }),
    )
  const background = make(extreme ? 100 : descriptions['worn rim'])
  const edited = phrase === 'worn rim' ? background : make(descriptions[phrase])
  const c = edited.records[0]
  const dxM = (Math.PI * radiusM) / (2 * N),
    dyM = dxM * Math.SQRT1_2
  if (
    c.radiusM >= 127 * dyM ||
    edited.records.slice(1).some((r) => Math.hypot(...r.up.map((v, i) => v - c.up[i])) <= r.radius + c.radius)
  )
    throw Error('Fixture requires a complete isolated basin')
  const identity = background.records.map((r) => [seed, r.id, r.up, r.radiusM])
  // Rotate the fixture frame so the event lies on the seam. Increasing
  // unfolded x points from +Y toward +X, increasing y along cube +Z.
  function page(px, py) {
    if (![px, py].every((v) => Number.isInteger(v) && v >= 0 && v < 4)) throw Error('Page outside fixture')
    const height = new Float32Array(65 * 65),
      loose = new Float32Array(65 * 65)
    const right = px >= 2
    for (let j = 0; j <= 64; j++)
      for (let i = 0; i <= 64; i++) {
        const x = (px - 2) * 64 + i,
          y = (py - 2) * 64 + j
        const [a, b, d] = right ? direction(0, N / 2 - y, x, N) : direction(2, N + x, N / 2 + y, N)
        const up = c.up.map((v, k) => Math.SQRT1_2 * ((a + b) * v + (a - b) * c.along[k]) + d * c.across[k])
        // Limit the edit to event 0. This fixture has isolated supports.
        const local = Math.hypot(...up.map((v, k) => v - c.up[k])) < c.radius
        const sample = (local ? edited : background).sample(up, host, 0)
        height[j * 65 + i] = host + sample.heightM
        loose[j * 65 + i] = sample.looseM
      }
    return { height, loose }
  }
  const revision = hash(JSON.stringify([version, seed, radiusM, N, phrase, dry, extreme]))
  return {
    page,
    revision,
    identity,
    dxM,
    dyM,
    name,
    diameterM: 2 * c.rim * c.radiusM,
    frame: [c.along, c.across, c.up],
  }
}

export function survey(request, reverse = false) {
  const model = basin(request)
  const height = new Float32Array(n * n).fill(NaN),
    loose = new Float32Array(n * n)
  let shared = 0,
    seam = 0
  const keys = Array.from({ length: 16 }, (_, i) => i)
  for (const key of reverse ? keys.reverse() : keys) {
    const px = key % 4,
      py = Math.floor(key / 4)
    const tile = model.page(px, py)
    for (let y = 0; y <= 64; y++)
      for (let x = 0; x <= 64; x++) {
        const i = (py * 64 + y) * n + px * 64 + x,
          j = y * 65 + x
        if (Number.isFinite(height[i])) {
          if (height[i] !== tile.height[j] || loose[i] !== tile.loose[j]) throw Error('Boundary disagrees')
          shared++
          if (px * 64 + x === 128) seam++
        }
        height[i] = tile.height[j]
        loose[i] = tile.loose[j]
      }
  }
  const { page, ...metadata } = model
  const reading = readRim(height, n, model.dxM, model.dyM)
  return {
    height,
    loose,
    report: { ...metadata, request, shared, seam, reading, heightHash: hash(height), looseHash: hash(loose) },
  }
}

function hillshade(h, dx, dy) {
  const pixels = new Uint8Array(n * n * 4)
  for (let i = 0; i < h.length; i++) {
    const x = (h[i % n < n - 1 ? i + 1 : i] - h[i % n ? i - 1 : i]) / (2 * dx)
    const y = (h[i + n < h.length ? i + n : i] - h[i >= n ? i - n : i]) / (2 * dy)
    const light = Math.max(0, (0.55 + 0.62 * x + 0.56 * y) / Math.hypot(x, y, 1))
    const shade = Math.min(255, 28 + 213 * light)
    pixels.set([shade * 0.96, shade * 0.98, shade, 255], i * 4)
  }
  // Display square metres. The raw cube raster has unequal sample pitches.
  const square = new Uint8Array(pixels.length)
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const col = Math.round(((x - 128) * dy) / dx + 128)
      const i = (y * n + col) * 4
      square.set(pixels.subarray(i, i + 4), (y * n + x) * 4)
    }
  }
  return png(square, n)
}

function cost(request) {
  const start = performance.now()
  const model = basin(request)
  const sample = model.page(1, 1)
  const setupMs = performance.now() - start
  const durations = []
  for (let i = 0; i < 112; i++) {
    const before = performance.now()
    model.page(i % 4, Math.floor(i / 4) % 4)
    if (i >= 16) durations.push(performance.now() - before)
  }
  durations.sort((a, b) => a - b)
  return {
    setupIncludingFirstPageMs: setupMs,
    warmPages: durations.length,
    p50Ms: durations[47],
    p95Ms: durations[91],
    pageBytes: sample.height.byteLength + sample.loose.byteLength,
    residentFieldBytes: n * n * 8,
    processRssBytes: process.memoryUsage().rss,
  }
}

export function compare(worn, fresh) {
  if (worn.status !== 'measured' || fresh.status !== 'measured') return false
  const [x, y] = worn.centrePx
  return (
    Math.hypot(x - fresh.centrePx[0], y - fresh.centrePx[1]) < 1 &&
    Math.abs(worn.diameterM / fresh.diameterM - 1) < 0.1 &&
    fresh.halfHeightWidthM < 0.75 * worn.halfHeightWidthM
  )
}

function run(args) {
  const {
    values: { out, reverse, read, dx, dy },
  } = parseArgs({
    args,
    options: {
      read: { type: 'string' },
      dx: { type: 'string' },
      dy: { type: 'string' },
      out: { type: 'string' },
      reverse: { type: 'boolean', default: false },
    },
  })
  if (read) {
    const bytes = readFileSync(read)
    const raster =
      bytes.length === n * n * 4
        ? Float32Array.from({ length: n * n }, (_, i) => bytes.readFloatLE(i * 4))
        : null
    console.log(JSON.stringify(readRim(raster, n, Number(dx), Number(dy))))
    return
  }
  if (!out) throw Error('Provide --out <directory>')
  mkdirSync(out, { recursive: true })
  const request = { seed: 1, radiusM: 1737400, phrase: 'worn rim' }
  const timings = cost(request)
  const cases = {}
  for (const [label, change] of Object.entries({
    worn: {},
    fresh: { phrase: 'fresh rim' },
    renamed: { name: 'B' },
    dry: { dry: true },
    extreme: { extreme: true },
  })) {
    const { height, loose, report } = survey({ ...request, ...change }, reverse)
    cases[label] = report
    if (label === 'worn' || label === 'fresh' || label === 'extreme') {
      writeFileSync(join(out, label + '.png'), hillshade(height, report.dxM, report.dyM))
      writeFileSync(join(out, label + '.f32'), height)
    }
    if (label === 'worn') {
      // Displace the separate loose-material field by a quarter chart.
      const displaced = loose.map((_, i) => loose[i - (i % n) + (((i % n) + 64) % n)])
      // Check whether the material remains centred on the independently read bowl.
      function offset(field) {
        let mass = 0,
          x = 0,
          y = 0
        for (let i = 0; i < field.length; i++) {
          const w = Math.max(0, field[i])
          mass += w
          x += w * (i % n)
          y += w * Math.floor(i / n)
        }
        const [cx, cy] = report.reading.centrePx
        return Math.hypot(x / mass - cx, y / mass - cy)
      }
      report.materialOffsetPx = offset(loose)
      report.displacedOffsetPx = offset(displaced)
      report.displacedHash = hash(displaced)
      report.displacedReading = readRim(height, n, report.dxM, report.dyM)
    }
  }
  const { worn, fresh, renamed, dry, extreme } = cases
  const checks = {
    blindChange: compare(worn.reading, fresh.reading),
    fixedCatalogue: [fresh, renamed, dry].every(
      (v) => v.diameterM === worn.diameterM && JSON.stringify(v.identity) === JSON.stringify(worn.identity),
    ),
    rename:
      renamed.revision === worn.revision &&
      renamed.heightHash === worn.heightHash &&
      renamed.looseHash === worn.looseHash,
    dry: dry.heightHash === worn.heightHash,
    material:
      worn.materialOffsetPx < 5 &&
      worn.displacedOffsetPx > 20 &&
      worn.displacedHash !== worn.looseHash &&
      JSON.stringify(worn.displacedReading) === JSON.stringify(worn.reading),
    flat: readRim(new Float32Array(n * n), n, 90, 90).status === 'unknown',
  }
  const evidence = {
    version,
    n,
    N,
    hostM: host,
    source: 'Planet Lab procedural impacts, isolated level host',
    model: null,
    confidence: 'controlled comparison only',
    cases,
    checks,
    extremePass: compare(extreme.reading, fresh.reading),
  }
  for (const [file, data] of Object.entries({ evidence, timings }))
    writeFileSync(join(out, file + '.json'), JSON.stringify(data, null, 2) + '\n')
  console.log({ checks, extremePass: evidence.extremePass, timings })
  if (!Object.values(checks).every(Boolean)) process.exitCode = 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) run(process.argv.slice(2))
