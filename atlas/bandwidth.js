import { stride } from './field.js'
import { random } from './paint.js'

// Choose a bandwidth in scene coordinates before projection. A few large
// kernels carry most of the integrated weight. Small ones trace local detail.
// Redistribute within spatial cells to keep the coarse weight map fixed.
export function bandwidth(field, p, profile) {
  const a = field.rows
  const rng = random(p.seed + 7919)
  const cells = new Map()
  const detail = p.detail ?? 0.45
  const budget = Math.min(1.65, Math.max(0.68, (8000 / p.count) ** 0.31))
  const groups = []
  const [base, aspect, cellSize] = profile
  for (let j = 0; j < a.length; j += stride) {
    if (a[j + 13] === 2) continue
    const bin = [0, 1, 2].map((k) => Math.floor(a[j + k] / cellSize)).join(',')
    let cell = cells.get(bin)
    if (!cell) {
      cell = { mass: 0, weighted: 0, n: 0 }
      cells.set(bin, cell)
    }
    cell.mass += a[j + 9]
    cell.n++
    groups.push(cell)
  }
  let i = 0
  for (let j = 0; j < a.length; j += stride) {
    if (a[j + 13] === 2) continue
    const cell = groups[i++]
    const [xx, xy, xz, yy, yz, zz] = a.subarray(j + 3, j + 9)
    const k = Math.sqrt(
      ((xx - yy) ** 2 + (yy - zz) ** 2 + (zz - xx) ** 2) / 2 + 3 * (xy * xy + xz * xz + yz * yz),
    )
    const v = (xx + yy + zz - k) / 3
    const crowd = Math.min(1.7, Math.max(0.69, ((p.count * 0.009 + 1) / (cell.n + 2)) ** 0.21))
    const t = rng()
    const band = t < 0.12 ? 0 : t < 0.57 ? 1 : 2
    const scale = [2.05, 1, 0.35][band] * (0.66 + 0.7 * rng())
    // Avoid isolated bright beads where a cell has too few samples
    // to support an additional level of fine structure.
    const support = cell.n < 8 ? Math.max(scale, 1.18) : scale
    const w = base * budget * crowd * support * (0.82 + 0.36 * Math.min(1, Math.sqrt(v) / base))
    const ratio = 1 + (aspect - 1) * (band === 0 ? 0.26 : band === 1 ? 1 : 1.42) * (0.42 + 0.95 * rng())
    // Preserve each generator's local tangent while changing its support.
    const gain = k > 1e-12 && k > v * 1e-4 ? (w * w * (ratio * ratio - 1)) / k : 0
    for (let l = 3; l <= 8; l++) {
      const diagonal = l === 3 || l === 6 || l === 8
      a[j + l] = diagonal ? w * w + (a[j + l] - v) * gain : a[j + l] * gain
    }
    const share = [0.64 - 0.52 * detail, 0.34 + 0.02 * detail, 0.02 + 0.5 * detail][band]
    a[j + 9] *= (share / [0.12, 0.45, 0.43][band]) * (0.5 + rng())
    cell.weighted += a[j + 9]
  }
  i = 0
  for (let j = 0; j < a.length; j += stride) {
    if (a[j + 13] === 2) continue
    const cell = groups[i++]
    a[j + 9] *= cell.mass / cell.weighted
  }
  return field
}
