import { stride, unit, cross, scale } from '../../atlas/field.js'
import { defaults, controls, size } from '../../atlas/bezier.js'
export * from '../../atlas/bezier.js'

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
