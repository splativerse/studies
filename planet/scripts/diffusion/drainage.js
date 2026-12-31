import { clamp, noiseField } from '../../../atlas/paint.js'
import { flood } from '../../src/basins.js'

// The routing domain is the entire cached prediction, never the viewport.
// Land draining off its edge has an unknown destination. Only water
// connected to the raster perimeter at or below zero spill counts as open sea.
export const maxShift = 30
const stepM = 90
export function drainage(raw, n) {
  if (raw.length !== n * n) throw Error('Invalid drainage grid')
  const area = new Float64Array(raw.length)
  for (let i = 0; i < raw.length; i++) if (raw[i] > 0) area[i] = stepM ** 2
  const edge = (i) => i < n || i >= raw.length - n || i % n === 0 || i % n === n - 1
  const { receiver, spillM, areaM2 } = flood(
    raw,
    area,
    edge,
    (i, visit) => {
      const x = i % n
      for (let row = i - n; row <= i + n; row += n) {
        if (row < 0 || row >= raw.length) continue
        if (x > 0) visit(row - 1)
        if (row !== i) visit(row)
        if (x < n - 1) visit(row + 1)
      }
    },
    -Infinity,
  )
  // Retain the underwater receiver tree. It connects each outlet to the
  // deepest available route to open water without crossing higher ground.
  const mouths = []
  for (let i = 0; i < raw.length; i++) {
    const next = receiver[i]
    if (next < 0 || spillM[i] <= 0 || spillM[next] > 0 || areaM2[i] < 2e6) continue
    // Mean water depth within 1.62 km, sampled at about 270 m intervals.
    let depth = 0,
      count = 0,
      dx = 0,
      dy = 0
    const x = i % n,
      y = Math.floor(i / n)
    for (let a = -6; a <= 6; a++)
      for (let b = -6; b <= 6; b++) {
        if (a * a + b * b > 36) continue
        const u = x + 3 * a,
          v = y + 3 * b
        if (u < 0 || u >= n || v < 0 || v >= n) continue
        const k = v * n + u
        if (spillM[k] <= 0) {
          depth -= raw[k]
          count++
          dx += a
          dy += b
        }
      }
    const length = Math.hypot(dx, dy)
    if (length)
      mouths.push({ x, y, km2: areaM2[i] / 1e6, depth: depth / count, dx: dx / length, dy: dy / length })
  }
  return { mouths, areaM2, spillM, receiver }
}

// Width grows with catchment length scale. A steep offshore drop limits
// the reach of the fan. The numbers are visual controls, not sediment rates.
export function fans(raw, n, { mouths, spillM, areaM2, receiver }, seed = 0) {
  const noise = noiseField(seed)
  const weight = new Float32Array(raw.length)
  const streams = new Float32Array(raw.length)
  for (let i = 0; i < raw.length; i++) {
    if (spillM[i] <= 0 || areaM2[i] < 2e6) continue
    // Give potential channels a legible footprint when the chart is reduced.
    const a = areaM2[i] / 1e6
    for (let j = -1; j <= 1; j++)
      for (let k = -1; k <= 1; k++) {
        const x = (i % n) + k,
          y = Math.floor(i / n) + j
        if (x < 0 || x >= n || y < 0 || y >= n) continue
        const index = y * n + x
        streams[index] = Math.max(streams[index], Math.log2(a) * (k || j ? 0.55 : 1))
      }
  }
  for (const { x, y, km2, depth, dx, dy } of mouths) {
    const size = Math.sqrt(km2)
    const shelf = 1 / (1 + depth / 15)
    const radius = (Math.min(15000, 500 + size * 570) * Math.sqrt(shelf)) / stepM
    const strength = clamp(size / 10) * shelf
    const reach = Math.ceil(1.6 * radius)
    for (let j = Math.max(0, y - reach); j <= Math.min(n - 1, y + reach); j++)
      for (let i = Math.max(0, x - reach); i <= Math.min(n - 1, x + reach); i++) {
        const k = j * n + i
        const along = ((i - x) * dx + (j - y) * dy) / radius
        const across = ((j - y) * dx - (i - x) * dy) / radius
        const bend = 0.19 * noise(i / 24, j / 24) + 0.07 * noise(i / 7, j / 7)
        const r2 = (along - 0.32 + bend * 0.6) ** 2 + ((across + bend) / (0.55 + 0.4 * clamp(along))) ** 2
        if (r2 >= 1) continue
        // Keep existing headlands, islands and deep channels intact.
        const shallow = 1 / (1 + (raw[k] / (raw[k] > 0 ? 9 : 35)) ** 2)
        const influence = strength * shallow * (1 - r2) ** 2
        weight[k] = 1 - (1 - weight[k]) * (1 - influence)
      }
  }
  // A protected path can shoal to 1.5 m below sea level. Never dig a
  // trench into deep water or raise the bed above the existing outlet.
  const protection = new Float32Array(weight.length)
  for (const { x, y, km2 } of mouths) {
    const radius = Math.min(6, 1.5 + 0.14 * Math.sqrt(km2))
    const r = Math.ceil(radius)
    for (let k = y * n + x; k >= 0; k = receiver[k]) {
      const cx = k % n,
        cy = Math.floor(k / n)
      for (let j = Math.max(0, cy - r); j <= Math.min(n - 1, cy + r); j++)
        for (let i = Math.max(0, cx - r); i <= Math.min(n - 1, cx + r); i++) {
          const amount = clamp(1 - ((i - cx) ** 2 + (j - cy) ** 2) / radius ** 2)
          const index = j * n + i
          protection[index] = Math.max(protection[index], amount)
        }
    }
  }
  for (let i = 0; i < weight.length; i++) {
    const safe = Math.max(0, -raw[i] - 1.5) / maxShift
    weight[i] -= protection[i] * Math.max(0, weight[i] - safe)
  }
  return { weight, streams }
}
