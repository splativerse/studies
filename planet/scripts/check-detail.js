import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { direction } from '../src/cube.js'
import { flood } from '../src/basins.js'
import { coastHeights } from '../src/region.js'
import {
  belt,
  detailKey,
  digest,
  dot,
  finalize,
  fineHeight,
  mosaic,
  regionalKey,
  sample,
  step,
} from './terrain-detail.js'

const span = 64,
  width = span + 1,
  halo = width + 2
const mid = 2 * span,
  n = mid * 2 + 1
const area = n * n
const rad = Math.PI / 180
const cubeN = 131072
const tileIds = Array.from({ length: 16 }, (_, i) => i)
const owner = (x, y) => Math.min(3, x >> 6) + 4 * Math.min(3, y >> 6)
const differences = (a, b) => a.reduce((count, v, i) => count + (v !== b[i]), 0)
const bytes = (object) => Object.values(object).reduce((sum, v) => sum + (v.byteLength ?? 0), 0)

function frame(lat, lon) {
  const c = Math.cos(lon * rad),
    s = Math.sin(lon * rad)
  const u = Math.cos(lat * rad),
    v = Math.sin(lat * rad)
  return [
    [c, 0, -s],
    [-s * v, u, -c * v],
    [s * u, v, c * u],
  ]
}

export function example(edge = false) {
  const a = Math.SQRT1_2
  const axes = edge
    ? [
        [a, -a, 0],
        [0, 0, -1],
        [a, a, 0],
      ]
    : frame(35, -68)
  return {
    name: edge ? 'rotated' : 'coast',
    edge,
    axes,
    radiusM: edge ? (cubeN * 2 * step) / Math.PI : 6371000,
    charts: [{ id: 'coast', axes, raw: coastHeights() }],
  }
}

// Optional local inputs are the unmodified float32 fields and sidecars.
function loadSite(name, paths) {
  const sites = { wash: [35.75657858, -68.01558495], sterile: [-5.6371012, 67.4764364] }
  assert(sites[name] && paths.length, 'Expected wash or sterile followed by raw .f32 paths')
  let radiusM, terrain
  const charts = paths.map((path) => {
    assert(path.endsWith('.f32'))
    const { guide, sha256 } = JSON.parse(readFileSync(path.slice(0, -4) + '.json'))
    const data = readFileSync(path)
    assert.equal(digest(data), sha256)
    assert.equal(data.length, 1024 ** 2 * 4)
    const raw = new Float32Array(data.buffer, data.byteOffset, 1024 ** 2)
    assert(raw.every(Number.isFinite))
    terrain ??= guide.terrainId
    radiusM ??= guide.params.radiusKm * 1000
    assert.equal(guide.terrainId, terrain)
    assert.equal(guide.params.radiusKm * 1000, radiusM)
    return { id: sha256, raw, axes: guide.axes }
  })
  return { name, charts, radiusM, axes: frame(...sites[name]) }
}

function position(site, x, y, right = false) {
  x -= mid
  y -= mid
  if (site.edge) {
    // +Y to +X. The same seam vertex has two independent face addresses.
    return x > 0 || (x === 0 && right)
      ? direction(0, cubeN / 2 - y, x, cubeN)
      : direction(2, cubeN + x, cubeN / 2 + y, cubeN)
  }
  const [east, north, centre] = site.axes
  const u = Math.tan((x * step) / site.radiusM),
    v = Math.tan((y * step) / site.radiusM)
  const p = centre.map((c, i) => c + east[i] * u - north[i] * v)
  const length = Math.hypot(...p)
  return p.map((c) => c / length)
}

function reference(site, offset) {
  const ground = mosaic(site.charts, site.radiusM)
  const base = new Float32Array(area),
    edited = new Float32Array(area)
  for (let i = 0; i < area; i++) {
    const up = position(site, i % n, Math.floor(i / n))
    base[i] = ground(up)
    edited[i] = base[i] + offset(up)
  }
  return { base, edited }
}

// Recover the two spatial frequencies from zero crossings of the actual
// signed height difference. Use projected metres even on the skew cube grid.
function measureBelt(site, base, edited) {
  function frequency(horizontal) {
    const crossings = []
    let previous, distance
    for (let j = 0; j < n; j++) {
      const x = horizontal ? j : mid,
        y = horizontal ? mid : j
      const i = y * n + x
      const delta = edited[i] - base[i]
      const d = dot(position(site, x, y), site.axes[horizontal ? 0 : 1]) * site.radiusM
      if (j && previous < 0 !== delta < 0)
        crossings.push(distance + ((d - distance) * previous) / (previous - delta))
      previous = delta
      distance = d
    }
    assert(crossings.length >= 2)
    return (crossings.length - 1) / (2 * Math.abs(crossings.at(-1) - crossings[0]))
  }
  const east = frequency(true),
    north = frequency(false)
  const centre = mid * n + mid
  const diff = (i) => edited[i] - base[i]
  const sign = Math.sign((diff(centre + 1) - diff(centre - 1)) * (diff(centre + n) - diff(centre - n)))
  return { spacingM: 1 / Math.hypot(east, north), strikeDeg: Math.atan2(sign * north, east) / rad }
}

// One priority frontier for the fixed domain. Resolve all eight neighbours
// via the current owner's halo, with canonical IDs for flats and tributaries.
function tiled(site, offset, reverse) {
  const ground = mosaic(reverse ? site.charts.toReversed() : site.charts, site.radiusM)
  const edited = new Float32Array(area).fill(NaN)
  const home = new Int32Array(area).fill(-1)
  const ids = new Int32Array(16 * halo ** 2).fill(-1)
  const values = new Float32Array(ids.length)
  for (const tile of reverse ? tileIds.toReversed() : tileIds) {
    const x0 = (tile % 4) * span,
      y0 = (tile >> 2) * span
    for (let j = -1; j <= width; j++)
      for (let k = -1; k <= width; k++) {
        const x = x0 + k,
          y = y0 + j
        if (x < 0 || y < 0 || x >= n || y >= n) continue
        const p = tile * halo ** 2 + (j + 1) * halo + k + 1
        const i = y * n + x
        const up = position(site, x, y, x0 >= mid)
        ids[p] = i
        values[p] = Math.fround(ground(up)) + offset(up)
        if (owner(x, y) === tile) {
          assert.equal(home[i], -1)
          home[i] = p
          edited[i] = values[p]
        }
      }
  }
  assert(home.every((p) => p >= 0))
  for (let p = 0; p < ids.length; p++) if (ids[p] >= 0) assert.equal(values[p], edited[ids[p]], 'regional overlap')
  const sinks = (i) => i < n || i >= area - n || i % n === 0 || i % n === n - 1
  const neighbours = (i, visit) => {
    const p = home[i]
    for (let j = -1; j <= 1; j++)
      for (let k = -1; k <= 1; k++) {
        const next = ids[p + j * halo + k]
        if (next >= 0 && next !== i) visit(next)
      }
  }
  const routes = flood(
    edited,
    Float64Array.from(edited, (h) => (h > 0 ? step ** 2 : 0)),
    sinks,
    neighbours,
    -Infinity,
  )
  let transfers = 0,
    acrossCentre = 0
  for (let i = 0; i < area; i++) {
    const down = routes.receiver[i]
    if (down < 0 || !routes.areaM2[i]) continue
    if (Math.floor(home[i] / halo ** 2) === Math.floor(home[down] / halo ** 2)) continue
    const delta = (down % n) - (i % n) + halo * (Math.floor(down / n) - Math.floor(i / n))
    assert.equal(ids[home[i] + delta], down, 'downstream halo')
    assert.equal(ids[home[down] - delta], i, 'upstream halo')
    transfers++
    if (i % n < mid !== down % n < mid) acrossCentre++
  }
  return { edited, routes, transfers, acrossCentre }
}

// Sample finalized fields at fine resolution. Conservatively carry channel
// and shoreline flags from every supporting vertex of the interpolation.
const pitch = step / 8
function pageInputs(site, fields, x0, y0, page) {
  const count = halo ** 2
  const h = new Float32Array(count),
    grade = new Float32Array(count),
    weight = new Float32Array(count)
  const blocked = new Uint8Array(count)
  const X = new Float64Array(count),
    Y = new Float64Array(count),
    Z = new Float64Array(count)
  for (let i = 0; i < count; i++) {
    const x = x0 + (((page % 2) - 1) * span + (i % halo) - 1) / 8
    const y = y0 + ((Math.floor(page / 2) - 1) * span + Math.floor(i / halo) - 1) / 8
    const up = position(site, x, y, page % 2)
    X[i] = site.radiusM * up[0]
    Y[i] = site.radiusM * up[1]
    Z[i] = site.radiusM * up[2]
    h[i] = sample(fields.height, n, x, y)
    grade[i] = sample(fields.grade, n, x, y)
    weight[i] = sample(fields.weight, n, x, y)
    const k = Math.floor(y) * n + Math.floor(x)
    for (const j of [k, k + 1, k + n, k + n + 1])
      if (fields.streams[j] || fields.contact[j] || fields.weight[j] >= 0.5 || fields.grade[j] <= 0.005)
        blocked[i] = 1
  }
  return { h, grade, weight, blocked, X, Y, Z }
}

function render({ h, grade, weight, blocked, X, Y, Z }, seed, footprint, out) {
  for (let i = 0; i < out.length; i++)
    out[i] = fineHeight(h[i], grade[i], weight[i], blocked[i], X[i], Y[i], Z[i], seed, footprint)
  return out
}

function localCheck(site, fields, revision, seed) {
  // Find active ground on the seam even if the chart centre is submerged.
  let y
  for (let row = 10; row < n - 10; row++) {
    const i = row * n + mid
    if (fields.height[i] <= 10 || fields.grade[i] <= 0.03 || fields.streams[i]) continue
    if (y === undefined || Math.abs(row - mid) < Math.abs(y - mid)) y = row
  }
  y ??= mid
  const pages = [0, 1, 2, 3].map((id) => pageInputs(site, fields, mid, y, id))
  const counts = []
  for (const footprint of [pitch, 45, 90]) {
    const cache = new Map()
    function get(id) {
      const key = detailKey(revision, seed, footprint, [mid, y, id])
      let item = cache.get(key)
      if (!item || digest(item.out) !== item.hash) {
        const out = render(pages[id], seed, footprint, new Float32Array(halo ** 2))
        item = { out, hash: digest(out) }
        cache.set(key, item)
      }
      return item.out
    }
    const original = pages.map((_, id) => get(id).slice())
    cache.clear()
    let changed = 0,
      protectedSamples = 0,
      wetSamples = 0,
      maxSlopeError = 0
    const shared = new Map()
    for (const id of [3, 2, 1, 0]) {
      const data = pages[id],
        out = get(id)
      assert.deepEqual(out, original[id])
      for (let j = 0; j < width; j++)
        for (let k = 0; k < width; k++) {
          const i = (j + 1) * halo + k + 1
          assert.equal(out[i] <= 0, data.h[i] <= 0)
          if (data.h[i] <= 0) wetSamples++
          if (data.blocked[i] || data.h[i] <= 2 || footprint >= step) {
            assert.equal(out[i], data.h[i])
            protectedSamples++
          }
          if (out[i] !== data.h[i]) changed++
          if (j && j !== span && k && k !== span) continue
          const index = ((id >> 1) * span + j) * (2 * span + 1) + (id % 2) * span + k
          const dx = (out[i + 1] - out[i - 1]) / (2 * pitch)
          const dy = (out[i + halo] - out[i - halo]) / (2 * pitch)
          if (shared.has(index)) {
            const other = shared.get(index)
            assert.equal(out[i], other.h)
            maxSlopeError = Math.max(maxSlopeError, Math.abs(dx - other.dx), Math.abs(dy - other.dy))
          } else shared.set(index, { h: out[i], dx, dy })
        }
    }
    assert.equal(maxSlopeError, 0)
    get(0)[halo + 1] = NaN
    assert.deepEqual(get(0), original[0])
    counts.push({ footprint, changed, protectedSamples, wetSamples, maxSlopeError })
  }
  return { counts, pages, centreRow: y }
}

function timing(pages, seed, site, fields, centreRow) {
  const out = new Float32Array(halo ** 2)
  const times = []
  for (let i = 0; i < 240; i++) {
    const start = performance.now()
    render(pages[i % 4], seed, pitch, out)
    if (i >= 40) times.push(performance.now() - start)
  }
  times.sort((a, b) => a - b)
  const full = []
  for (let i = 0; i < 120; i++) {
    const start = performance.now()
    render(pageInputs(site, fields, mid, centreRow, i % 4), seed, pitch, out)
    if (i >= 20) full.push(performance.now() - start)
  }
  full.sort((a, b) => a - b)
  return {
    p50Ms: times[99],
    p95Ms: times[189],
    withInputsP50Ms: full[49],
    withInputsP95Ms: full[94],
    pageInputBytes: bytes(pages[0]),
    outputBytes: out.byteLength,
    scratchArrayBytes: 0,
  }
}

export function check(site, spacingM, seed, benchmark = false) {
  const edit = { axes: site.axes, radiusM: site.radiusM, spacingM, strikeDeg: 60, seed, amplitudeM: 150 }
  const offset = belt(edit)
  const start = performance.now()
  const { base, edited } = reference(site, offset)
  const revision = regionalKey(base, edit)
  const fields = finalize(edited, n, seed)
  const coldMs = performance.now() - start
  const measured = measureBelt(site, base, edited)
  assert(Math.abs(measured.spacingM - spacingM) < 5 && Math.abs(measured.strikeDeg - edit.strikeDeg) < 0.1)
  const before = finalize(base, n, seed)
  let transfers, acrossCentre
  for (const reverse of [false, true]) {
    const candidate = tiled(site, offset, reverse)
    assert.deepEqual(candidate.edited, edited)
    for (const key of ['receiver', 'areaM2', 'spillM']) assert.deepEqual(candidate.routes[key], fields[key], key)
    // Once the halo solve agrees, use the ordinary whole-domain lab mixer
    // on owner heights. Its mouth search and deposits can span many pages.
    assert.deepEqual(finalize(candidate.edited, n, seed), fields)
    transfers = candidate.transfers
    acrossCentre = candidate.acrossCentre
  }
  assert.equal(regionalKey(base, edit), revision)
  const { counts, pages, centreRow } = localCheck(site, fields, revision, seed)
  return {
    site: site.name,
    spacingM,
    seed,
    revision,
    transfers,
    acrossCentre,
    measured,
    centreRow,
    rerouted: differences(before.receiver, fields.receiver),
    changedFans: differences(before.weight, fields.weight),
    changedChannels: differences(before.streams, fields.streams),
    deposited: differences(edited, fields.height),
    local: counts,
    ...(benchmark && {
      coldMs,
      fieldArrayBytes: bytes(fields) + base.byteLength + edited.byteLength,
      ...timing(pages, seed, site, fields, centreRow),
    }),
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [name, ...paths] = process.argv.slice(2)
  const sites = name ? [loadSite(name, paths)] : [example(), example(true)]
  for (const site of sites)
    for (const [spacing, seed] of [
      [3600, 704],
      [5400, 9354],
    ])
      console.log(JSON.stringify(check(site, spacing, seed, true)))
}
