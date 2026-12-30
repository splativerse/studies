import { cloud, scale, tau } from '../../atlas/field.js'
import { paths, direction } from '../../atlas/paths.js'
import { worldSampler } from './world.js'

// A transparent sample of surface material, measured in primary radii.
// A separate deterministic stream keeps the ring stable across budgets.
export function planetField({ item, disk, seed }, p) {
  const { limit, mass } = disk.result
  const visible = mass > 0 && limit > 1.1 && p.outer
  const extent = visible ? Math.max(1.4, limit * 1.1) : 1.24
  const R = 1 / extent
  const c = cloud(seed)
  const gas = item.shell.kind === 'gas'
  const sample = worldSampler(item, seed)
  const n = p.count
  const width = 2.08 * R * Math.sqrt(1 / n)
  for (let i = 0; i < n; i++) {
    const d = direction(i, n, c.rand),
      [x, , z] = d
    const { rgb, relief, texture } = sample(...d)
    const tint = rgb.map((a) => (a / 255) ** 2 * (1 + 0.3 * texture))
    const tangent = [-z, 0, x]
    c.put(
      scale(d, R * relief),
      width * (0.86 + 0.48 * c.rand()),
      (7 * R * R) / n,
      tint,
      tangent,
      c.rand() < 0.34 ? 1 : gas ? 4.5 : 2.4,
      1,
    )
  }
  if (visible) {
    const depth = Math.min(1, Math.sqrt((mass / item.body.mass) * 1e7))
    const color = disk.grain < 2 ? [0.54, 0.84, 1] : [1, 0.67, 0.38]
    const debris = cloud(seed + 573)
    const area = Math.PI * (limit * limit - 1.21) * R * R
    for (let i = 0; i < n; i++) {
      const a = tau * debris.rand(),
        t = debris.rand()
      const r = (1.1 + t * (limit - 1.1)) * R
      const gap = Math.abs(t - 0.64) < 0.023 || Math.abs(t - 0.81) < 0.009
      const weight = ((gap ? 0.015 : 0.55 + 0.24 * Math.sin(91 * t) + 0.2 * debris.rand()) * area * depth) / n
      const w = Math.min(0.006, 0.22 * (limit - 1.1) * R) * Math.sqrt(8000 / n)
      c.put(
        [r * Math.cos(a), 0.002 * debris.normal(), r * Math.sin(a)],
        w,
        weight,
        color,
        [-Math.sin(a), 0, Math.cos(a)],
        i % 5 ? 6 : 1,
      )
    }
  }
  const field = paths({ ...c.finish(), attachment: 'knots' }, p, (i, pos, sigma, axis, k) => {
    if (!k) return null
    if (i >= n || gas) return { radial: [pos[0], 0, pos[2]] }
    return { radial: pos, tangent: [-pos[2], 0, pos[0]] }
  })
  return {
    field,
    radius: R * (item.shell.kind === 'clump' ? 0.83 : 1),
    entry: [item.shell.name, 2 * extent, 'primary radii'],
    description: visible ? 'Surface and bound debris' : 'Surface only',
    split: n,
  }
}
