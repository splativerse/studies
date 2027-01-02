// Studies-only experiment. Every edit starts from signed, pre-deposit metres.
import { createHash } from 'node:crypto'
import { drainage, fans, maxShift } from './diffusion/drainage.js'

export const step = 90
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const digest = (bytes) => createHash('sha256').update(bytes).digest('hex')
const key = (...inputs) => digest(JSON.stringify(inputs))
const clamp = (x) => Math.max(0, Math.min(1, x))

export function sample(grid, n, x, y) {
  const i = Math.floor(x),
    j = Math.floor(y)
  const a = x - i,
    b = y - j
  const row = (k) => grid[k] * (1 - a) + grid[k + 1] * a
  return row(j * n + i) * (1 - b) + row((j + 1) * n + i) * b
}

// Agree on the source before evaluating any regional operation. Use a fixed
// chart set and a stable summation order even when requests arrive backwards.
export function mosaic(charts, radiusM) {
  const ordered = [...charts].sort((a, b) => a.id.localeCompare(b.id))
  return (up) => {
    let sum = 0,
      total = 0
    for (const { axes, raw } of ordered) {
      const z = dot(up, axes[2])
      if (z <= 0) continue
      const x = 511.5 + (Math.atan2(dot(up, axes[0]), z) * radiusM) / step
      const y = 511.5 + (Math.atan2(-dot(up, axes[1]), z) * radiusM) / step
      const t = clamp(Math.min(x, y, 1023 - x, 1023 - y) / 128)
      if (!t) continue
      const w = t * t * (3 - 2 * t)
      sum += w * sample(raw, 1024, x, y)
      total += w
    }
    if (!total) throw Error('Missing pre-deposit coverage')
    return sum / total
  }
}

// Strike is clockwise from north. Distances are projections of body-fixed
// chords into one belt frame, independent of chart, tile and sampling scale.
export function belt({ axes, radiusM, spacingM, strikeDeg, seed, amplitudeM }) {
  const a = (strikeDeg * Math.PI) / 180
  const phase = (Math.imul(seed, 2654435761) >>> 0) * ((2 * Math.PI) / 2 ** 32)
  return (up) => {
    const east = dot(up, axes[0]) * radiusM,
      north = dot(up, axes[1]) * radiusM
    const across = east * Math.cos(a) - north * Math.sin(a)
    const along = east * Math.sin(a) + north * Math.cos(a)
    const envelope = Math.exp(-((across / 11000) ** 2 + (along / 18000) ** 2))
    return amplitudeM * envelope * Math.cos((2 * Math.PI * across) / spacingM + phase)
  }
}

export function regionalKey(base, edit) {
  return key('regional-v1', digest(base), edit)
}

export function finalize(edited, n, seed) {
  const routes = drainage(edited, n)
  const { weight, streams } = fans(edited, n, routes, seed)
  // The fixture uses a fixed sea-level reference and the lab's 20% mix.
  const height = edited.map((h, i) => h + 0.2 * weight[i] * maxShift * Math.tanh(-h / maxShift))
  const wet = Uint8Array.from(height, (h) => h <= 0)
  const contact = new Uint8Array(height.length)
  const grade = new Float32Array(height.length)
  for (let i = 0; i < height.length; i++) {
    const l = i % n ? i - 1 : i,
      r = (i + 1) % n ? i + 1 : i
    const u = i < n ? i : i - n,
      d = i + n >= height.length ? i : i + n
    contact[i] = wet[l] !== wet[r] || wet[u] !== wet[d] || wet[i] !== wet[l] || wet[i] !== wet[u]
    grade[i] = Math.hypot((height[r] - height[l]) / (r - l), ((height[d] - height[u]) * n) / (d - u)) / step
  }
  return { ...routes, weight, streams, height, wet, contact, grade }
}

export function detailKey(revision, seed, footprintM, page) {
  return key('detail-v1', revision, seed, footprintM, page)
}

// Local detail consumes finalized provider fields. It never re-routes.
export function fineHeight(h, grade, weight, protectedSite, x, y, z, seed, footprintM) {
  if (protectedSite || h <= 2 || grade <= 0.005 || weight >= 0.5 || footprintM >= step) return h
  const gain = clamp((grade - 0.005) * 20) * (1 - 2 * weight)
  const phase = (Math.imul(seed, 2246822519) >>> 0) * ((2 * Math.PI) / 2 ** 32)
  const long = Math.sin(0.027 * x + 0.016 * y - 0.022 * z + phase)
  const short = Math.cos(0.052 * y - 0.059 * x + 0.043 * z - phase)
  const shape = long * (1 - footprintM / step) + 0.35 * short * clamp(1 - footprintM / 32)
  return h + Math.min(1.5, (h - 2) / 2) * gain * shape
}
