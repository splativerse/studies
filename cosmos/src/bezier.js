// A spatial primitive is the convolution of an isotropic Gaussian with
// the measure 6t(1-t)dt on a cubic. Variables in this file are in scene units.
// Each record holds sigma and four XYZ points. Zero sigma keeps the ellipsoid.
import { stride, unit, cross, scale } from '../../atlas/field.js'

export const size = 13
export const defaults = { kernel: 'bezier', bend: 1, reach: 1 }
export function point(curve, t) {
  const s = 1 - t
  return [0, 1, 2].map(
    (k) =>
      curve[1 + k] * s ** 3 +
      3 * curve[4 + k] * s * s * t +
      3 * curve[7 + k] * s * t * t +
      curve[10 + k] * t ** 3,
  )
}

// Fit one Gaussian per interval. Integrate the Bernstein basis and its
// projection on standardized t using four-point Gauss-Legendre quadrature
// for the degree-six moment. CPU and GPU share the rule.
export function quadrature(count) {
  return Array.from({ length: count }, (_, i) => {
    const m = [0, 0, 0, 0],
      d = [0, 0, 0, 0]
    let weight = 0,
      first = 0,
      second = 0
    for (const [node, w] of [
      [0.8611363115940526, 0.3478548451374538],
      [0.3399810435848563, 0.6521451548625461],
    ]) {
      for (const sign of [-1, 1]) {
        const t = (i + 0.5 + 0.5 * node * sign) / count,
          s = 1 - t
        const mass = (3 * t * s * w) / count
        weight += mass
        first += mass * t
        second += mass * t * t
        ;[s ** 3, 3 * s * s * t, 3 * s * t * t, t ** 3].forEach((b, k) => {
          m[k] += mass * b
          d[k] += mass * b * t
        })
      }
    }
    const mean = first / weight,
      sd = Math.sqrt(second / weight - mean ** 2)
    return {
      weight,
      u: 2 * mean - 1,
      center: m.map((x) => x / weight),
      axis: d.map((x, k) => (x - m[k] * mean) / (weight * sd)),
    }
  })
}
export const stencils = [3, 6, 12].map(quadrature)
export function pieces(c, j) {
  if (!c[j]) return 1
  let length = 0
  for (let k = j + 1; k < j + 10; k += 3)
    length += Math.hypot(c[k + 3] - c[k], c[k + 4] - c[k + 1], c[k + 5] - c[k + 2])
  return length > c[j] * 26 ? 12 : length > c[j] * 10 ? 6 : 3
}

const cache = new WeakMap()
export function bake(field) {
  if (!field.sweeps) return field
  if (cache.has(field)) return cache.get(field)
  const c = field.sweeps,
    a = field.rows
  let count = 0
  for (let j = 0; j < c.length; j += size) count += pieces(c, j)
  const rows = new Float32Array(count * stride)
  let offset = 0
  for (let i = 0, j = 0; i < a.length; i += stride, j += size) {
    const copy = () => rows.set(a.subarray(i, i + stride), offset)
    if (!c[j]) {
      copy()
      offset += stride
      continue
    }
    const variance = c[j] ** 2
    const n = pieces(c, j),
      stencil = stencils.find((r) => r.length === n)
    for (const { weight, center, axis, u } of stencil) {
      copy()
      const combine = (v, k) =>
        v[0] * c[j + 1 + k] + v[1] * c[j + 4 + k] + v[2] * c[j + 7 + k] + v[3] * c[j + 10 + k]
      const x = combine(axis, 0),
        y = combine(axis, 1),
        z = combine(axis, 2)
      rows.set(
        [
          combine(center, 0),
          combine(center, 1),
          combine(center, 2),
          variance + x * x,
          x * y,
          x * z,
          variance + y * y,
          y * z,
          variance + z * z,
        ],
        offset,
      )
      rows[offset + 9] *= weight * (1 + u * (field.links?.[(j / size) * 4 + 1] ?? 0))
      offset += stride
    }
  }
  const result = { rows, lights: field.lights, shadows: field.shadows, populations: !!field.populations }
  cache.set(field, result)
  return result
}
export function controls(center, axis, normal, half, bow, skew = 0, out = new Float32Array(12), offset = 0) {
  // B(t)=center + h*u*axis + bow*(u^2 - 1/5 + skew*u^3)*normal,
  // u=2t-1. The density-weighted center stays fixed as bend changes.
  for (let k = 0; k < 3; k++) {
    const m = center[k],
      u = axis[k] * half,
      v = normal[k] * bow
    out[offset + k] = m - u + v * (0.8 - skew)
    out[offset + k + 3] = m - u / 3 + v * (-8 / 15 + skew)
    out[offset + k + 6] = m + u / 3 + v * (-8 / 15 - skew)
    out[offset + k + 9] = m + u + v * (0.8 + skew)
  }
  return out
}
export function wrap(field, p) {
  if (field.sweeps) return field
  const { bend, reach } = { ...defaults, ...p }
  const rows = field.rows
  const sweeps = new Float32Array((rows.length / stride) * size)
  const spherical = ['elliptical', 'globular', 'open'].includes(p.id)
  const groups = ['group', 'cluster'].includes(p.id)
  const centers = field.passage?.centersKpc.map((a) => scale(a, 1 / 50))
  let population = 0
  for (let j = 0, i = 0; j < rows.length; j += stride, i++) {
    let x = rows[j],
      y = rows[j + 1],
      z = rows[j + 2]
    if (centers) {
      const pops = field.populations
      if (i === pops[population + 1]?.start) population++
      const host = (i - pops[population].start) % 2
      x -= centers[host][0]
      z -= centers[host][2]
    }
    // C = vI + k aaᵀ. The dominant column of C - vI gives the
    // spine direction without an eigenvector solve or quaternion.
    const xx = rows[j + 3],
      xy = rows[j + 4],
      xz = rows[j + 5],
      yy = rows[j + 6],
      yz = rows[j + 7],
      zz = rows[j + 8]
    const k = Math.sqrt(
      ((xx - yy) ** 2 + (yy - zz) ** 2 + (zz - xx) ** 2) / 2 + 3 * (xy * xy + xz * xz + yz * yz),
    )
    const v = (xx + yy + zz - k) / 3,
      sigma = Math.sqrt(v)
    const diffuse = spherical && sigma > (p.id === 'elliptical' ? 0.018 : 0.002)
    if (k < v * 0.1 && !diffuse && !(groups && rows[j + 13] === 0)) continue
    let axis
    if (k > v * 0.1)
      axis = unit(xx >= yy && xx >= zz ? [xx - v, xy, xz] : yy >= zz ? [xy, yy - v, yz] : [xz, yz, zz - v])
    else axis = unit(cross([x, y, z], [Math.sin(i * 2.4), Math.cos(i * 1.3), Math.sin(i * 0.9)]))
    const along = x * axis[0] + y * axis[1] + z * axis[2]
    const inward = [axis[0] * along - x, axis[1] * along - y, axis[2] * along - z]
    const r = Math.hypot(...inward)
    if (r < 1e-6) continue
    const half = Math.min(0.32, Math.sqrt(5) * Math.max(Math.sqrt(k), sigma * (diffuse ? 1.45 : 1.8)) * reach)
    const bow = bend * Math.min(0.37 * half, (0.5 * half * half) / (r + 0.02) + 0.075 * half)
    controls(
      rows.subarray(j, j + 3),
      axis,
      inward,
      half,
      bow / r,
      0.14 * Math.sin(i * 2.4),
      sweeps,
      i * size + 1,
    )
    sweeps[i * size] = sigma
  }
  return { ...field, sweeps }
}
