// Post-erosion drainage in body coordinates. The original cube survey IDs
// and the bedrock sediment budget do not depend on this surface layer.
import { random, clamp } from '../../atlas/paint.js'
import { sampleGrid } from '../../atmos/src/flow.js'
import { precipitationGrid } from './deposits.js'
import { flood } from './basins.js'
import { featureIndex } from './features.js'

const unit = (v) => {
  const r = Math.hypot(...v)
  return v.map((x) => x / r)
}
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
// Subdivide an icosahedron, sharing the midpoint of every edge. A small
// seeded displacement breaks up parallel rows before sampling the heights.
function mesh(seed, depth) {
  const phi = (1 + Math.sqrt(5)) / 2,
    points = []
  for (const a of [-1, 1])
    for (const b of [-phi, phi]) {
      points.push(unit([0, a, b]), unit([b, 0, a]), unit([a, b, 0]))
    }
  let triangles = []
  for (let i = 0; i < 12; i++)
    for (let j = 0; j < i; j++)
      for (let k = 0; k < j; k++) {
        if (
          distance(points[i], points[j]) < 1.1 &&
          distance(points[j], points[k]) < 1.1 &&
          distance(points[k], points[i]) < 1.1
        )
          triangles.push(i, j, k)
      }
  for (let level = 0; level < depth; level++) {
    const edges = new Map(),
      next = []
    const stride = points.length
    function mid(i, j) {
      const key = Math.min(i, j) * stride + Math.max(i, j)
      if (!edges.has(key)) {
        edges.set(key, points.length)
        points.push(unit(points[i].map((x, k) => x + points[j][k])))
      }
      return edges.get(key)
    }
    for (let i = 0; i < triangles.length; i += 3) {
      const a = triangles[i],
        b = triangles[i + 1],
        c = triangles[i + 2]
      const u = mid(a, b),
        v = mid(b, c),
        w = mid(c, a)
      next.push(a, u, w, b, v, u, c, w, v, u, v, w)
    }
    triangles = next
  }
  const rng = random(seed ^ 0xa44d)
  const spacing = Math.sqrt((4 * Math.PI) / points.length)
  const adjacent = points.map((p, i) => {
    points[i] = unit(p.map((x) => x + (rng() - 0.5) * 0.46 * spacing))
    return []
  })
  for (let k = 0; k < triangles.length; k += 3) {
    for (let j = 0; j < 3; j++) {
      const i = triangles[k + j],
        b = triangles[k + ((j + 1) % 3)]
      if (!adjacent[i].includes(b)) {
        adjacent[i].push(b)
        adjacent[b].push(i)
      }
    }
  }
  return { points, adjacent, spacing }
}

// A fixed eight-sample year. The terrain stays independent of view and clock.
// Supply and loss are relative rates in the study's precipitation units.
function climate(p, model) {
  let average
  for (let step = 0; step < 8; step++) {
    const rain = precipitationGrid(model.frame(step * p.yearDays)[1].field)
    average ??= new Float32Array(rain.length / 2)
    for (let i = 0; i < average.length; i++) average[i] += (rain[2 * i] + rain[2 * i + 1]) / 8
  }
  const scratch = new Float64Array(1)
  return ([x, y, z], h) => {
    const rain = sampleGrid(average, 1, z, y, x, scratch)[0]
    const warmth = clamp((p.temperature + 16 - 25 * y * y - h * 0.005) / 40)
    return { runoff: rain * 0.32, loss: ((0.6 + 2.6 * warmth) * p.insolation) / 100 }
  }
}

// Each submerged subtree has a single exit at a saddle. Use contributing
// area and the elevation distribution to fill from the bottom up.
export function storage(heights, spill, available, cost) {
  const floor = heights[0]
  const fraction = cost > 0 ? clamp(available / cost) : Number(available > 0)
  const pos = fraction * heights.length
  const i = Math.floor(pos)
  const level =
    i === heights.length ? spill : heights[i] + (pos - i) * ((heights[i + 1] ?? spill) - heights[i])
  const dry = fraction < 0.04 || level - floor < 1
  return {
    kind: fraction === 1 ? 'overflow' : dry ? 'dry' : 'lake',
    level: dry && fraction < 1 ? floor : level,
    excess: Math.max(0, available - cost),
  }
}

// Return source-to-outlet order for a forest, including disconnected sinks.
function order(receiver) {
  const pending = new Uint8Array(receiver.length),
    queue = new Int32Array(receiver.length)
  let n = 0
  for (const i of receiver) if (i >= 0) pending[i]++
  for (let i = 0; i < receiver.length; i++) if (!pending[i]) queue[n++] = i
  for (let k = 0; k < n; k++) {
    const j = receiver[queue[k]]
    if (j >= 0 && !--pending[j]) queue[n++] = j
  }
  if (n !== receiver.length) throw Error('Cyclic river graph')
  return queue
}

export function rivers(ground, p, model, depth = 7) {
  if (p.medium !== 'water' || p.right === 'dry' || !p.coverage || p.coverage === 100) return null
  const { points, adjacent, spacing } = mesh(p.landSeed, depth)
  const count = points.length,
    cellKm2 = (spacing * p.radiusKm) ** 2
  const heights = Float32Array.from(points, ground)
  const area = Float64Array.from(heights, (h) => (h > 0 ? cellKm2 : 0))
  const wet = flood(
    heights,
    area,
    (i) => heights[i] <= 0,
    (i, visit) => adjacent[i].forEach(visit),
    0,
    true,
  )
  if (!wet) return null
  const { receiver, spillM } = wet
  // Prefer steepest descent per unit distance on open slopes. In depressions
  // retain the flood tree until we know whether the water reaches the sill.
  for (let i = 0; i < count; i++) {
    if (heights[i] <= 0 || heights[i] < spillM[i]) continue
    let slope = 0
    for (const j of adjacent[i]) {
      const drop = (spillM[i] - spillM[j]) / distance(points[i], points[j])
      if (drop > slope) {
        slope = drop
        receiver[i] = j
      }
    }
  }
  const sorted = order(receiver)
  const pool = new Int32Array(count).fill(-1),
    basins = new Map()
  for (let k = count - 1; k >= 0; k--) {
    const i = sorted[k],
      j = receiver[i]
    if (j < 0 || spillM[i] <= heights[i]) continue
    const root = pool[j] >= 0 && spillM[i] === spillM[j] ? pool[j] : i
    if (root === i) basins.set(i, { cells: [], spill: spillM[i], cost: 0 })
    pool[i] = root
    basins.get(root).cells.push(i)
  }
  // Spill through shallows and single-node pits below the map resolution.
  for (const [i, b] of basins) {
    if (b.cells.length < 2 || b.cells.every((k) => b.spill - heights[k] <= 5)) {
      for (const k of b.cells) pool[k] = -1
      basins.delete(i)
    }
  }
  const rates = climate(p, model),
    flow = new Float64Array(count)
  for (const i of sorted) {
    if (receiver[i] < 0) continue
    const { runoff, loss } = rates(points[i], heights[i])
    flow[i] += runoff
    const basin = basins.get(pool[i])
    if (basin) basin.cost += loss
    if (pool[i] === i) {
      const { cells, spill, cost } = basin
      cells.sort((a, b) => heights[a] - heights[b])
      const { kind, level, excess } = storage(
        cells.map((j) => heights[j]),
        spill,
        flow[i],
        cost,
      )
      const bottom = cells[0]
      Object.assign(basin, { kind, level, bottom, floor: heights[bottom] })
      if (kind !== 'overflow') {
        // Reroot the submerged tree at its lowest sample. All confluences
        // still meet, but there is no imaginary river over a dry pass.
        let down = -1,
          current = bottom
        for (;;) {
          const next = receiver[current]
          receiver[current] = down
          down = current
          if (current === i) break
          current = next
        }
        continue
      }
      flow[i] = excess
    }
    flow[receiver[i]] += flow[i]
  }
  // The flood's accumulated area included spill paths which can now be
  // closed. Recompute along the actual network and preserve stable node IDs.
  for (let i = 0; i < count; i++) area[i] = heights[i] > 0 ? cellKm2 : 0
  for (const i of order(receiver)) if (receiver[i] >= 0) area[receiver[i]] += area[i]
  const bodies = [...basins.values()].sort((a, b) => b.cells.length - a.cells.length)
  const sample = shorelines(points, bodies, spacing)
  const network = { points, heights, receiver, area, cellKm2, bodies, sample }
  return { ...network, channels: channels(network, ground) }
}

// Index only basin footprints. Project the local ground against a level
// water surface. A dry bed tints the lowest part of the exposed floor.
function shorelines(points, bodies, spacing) {
  const entries = bodies.flatMap((basin) => basin.cells.map((i) => ({ point: points[i], basin })))
  const near = featureIndex(
    entries,
    (e) => e.point,
    () => spacing * 1.08,
    64,
  )
  return (up, h) => {
    if (h <= 0) return null
    let best = Infinity,
      body = null
    for (const { point, basin } of near(up)) {
      const d = distance(point, up)
      if (d < best) {
        body = basin
        best = d
      }
    }
    if (!body || h >= body.spill) return null
    if (body.kind !== 'dry' && h <= body.level) return { body, depthM: body.level - h }
    const line = body.floor + 0.42 * (body.spill - body.floor)
    if (h <= line) return { body, depthM: 0 }
    return null
  }
}

// Shared cubic segments in body coordinates. Keep every junction fixed.
// The main branch sets the outgoing tangent. Tributaries have their own
// incoming tangent. Terminate at the sampled waterline when entering a lake.
function channels({ points, heights, receiver, area, cellKm2, sample }, ground) {
  const main = new Int32Array(points.length).fill(-1)
  for (let i = 0; i < receiver.length; i++) {
    const j = receiver[i]
    if (j >= 0 && (main[j] < 0 || area[i] > area[main[j]])) main[j] = i
  }
  const paths = []
  const underwater = (v, h) => h <= 0 || sample(v, h)?.depthM > 0
  for (let i = 0; i < receiver.length; i++) {
    const j = receiver[i]
    if (j < 0 || area[i] < cellKm2 * 4) continue
    const a = points[i],
      b = points[j]
    let start = a,
      end = b
    const from = underwater(a, heights[i]),
      to = underwater(b, heights[j])
    if (from && to) continue
    if (from || to) {
      let low = a,
        high = b
      for (let step = 0; step < 8; step++) {
        const mid = unit(low.map((v, k) => v + high[k]))
        if (underwater(mid, ground(mid)) === from) low = mid
        else high = mid
      }
      if (from) start = low
      else end = high
    }
    const previous = points[main[i]] ?? start
    const next = points[receiver[j]] ?? end
    const length = distance(start, end)
    const control = (origin, before, after) => {
      const scale = (length * 0.36) / (distance(before, after) || 1)
      return unit(origin.map((x, k) => x + (after[k] - before[k]) * scale))
    }
    paths.push({
      id: i,
      radius: 2 * length,
      a: start,
      u: control(start, previous, end),
      v: control(end, next, start),
      b: end,
      km2: area[i],
    })
  }
  return paths
}
