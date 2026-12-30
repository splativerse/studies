import { Group } from 'three'
import { clamp, derive, stream } from './model.js'
import { specimen } from './rock.js'
import { bands, bandLimits, validateField } from './fields.js'

// A conservative 16-sided footprint in the horizontal plane. Bounding
// disks alone leave large gaps around long slabs and broken columns.
const axes = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 8), Math.sin((i * Math.PI) / 8)])
function footprint(mesh) {
  const points = mesh.geometry.attributes.position
  const a = mesh.rotation.y,
    cos = Math.cos(a),
    sin = Math.sin(a)
  const lo = axes.map(() => Infinity),
    hi = axes.map(() => -Infinity)
  let radius = 0
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i) * cos + points.getZ(i) * sin,
      z = points.getZ(i) * cos - points.getX(i) * sin
    radius = Math.max(radius, x * x + z * z)
    for (let j = 0; j < axes.length; j++) {
      const d = x * axes[j][0] + z * axes[j][1]
      lo[j] = Math.min(lo[j], d)
      hi[j] = Math.max(hi[j], d)
    }
  }
  return { lo, hi, radius: Math.sqrt(radius), x: 0, z: 0 }
}
function intersects(a, b) {
  const x = a.x - b.x,
    z = a.z - b.z
  if (x * x + z * z > (a.radius + b.radius) ** 2) return false
  for (let i = 0; i < axes.length; i++) {
    const d = x * axes[i][0] + z * axes[i][1]
    if (a.hi[i] + d < b.lo[i] || a.lo[i] + d > b.hi[i]) return false
  }
  return true
}
// Each band owns its draws. Adding fine debris cannot shift, recolor or
// re-roll the blocks already in the field.
export function field(seed, p, options) {
  validateField(seed, p, options)
  const { composition, bed, large, medium, small, spacing, sorting, secondary, fraction } = options
  const group = new Group()
  group.name = composition
  group.userData = {
    tool: 'Lithos',
    version: 1,
    seed,
    params: { ...p },
    deposit: true,
    composition,
    bed,
    large,
    medium,
    small,
    spacing,
    sorting,
    secondary,
    fraction,
  }
  const center = specimen(seed, p)
  center.userData.band = 'Center'
  group.add(center)
  const footprints = [footprint(center)]
  const size = p.size / 1000
  const origin = derive(p).origin
  const flow = origin === 'Rope folds' || origin === 'Clinker breakup'
  const skew = stream(seed ^ 0x29d8)() - 0.5
  for (const [index, band] of bands.entries()) {
    const rng = stream(seed ^ Math.imul(index + 1, 0x3ab2391))
    const [min, max] = bandLimits(p.size, band, sorting)
    for (let i = 0; i < options[band.key]; i++) {
      const local = Math.floor(rng() * 2 ** 32)
      const place = stream(local ^ 0x5f4a9)
      const params = {
        ...p,
        size: min * (max / min) ** rng(),
        form: clamp(p.form + (rng() - 0.5) * (flow ? 21 : 36), 0, 100),
      }
      if (rng() * 100 < fraction) {
        params.material = secondary
        if (secondary === 'Scoria' && origin !== 'Clinker breakup') params.origin = 'Gas expansion'
        else if (secondary === 'Basalt' && p.material === 'Scoria') params.pores *= 0.38
      }
      const level = (params.origin === 'Rope folds' ? [5, 4, 2] : [4, 3, 2])[index]
      const rock = specimen(local, params, level)
      rock.userData.band = band.label
      rock.rotation.y = flow ? (rng() - 0.5) * 0.58 : rng() * Math.PI * 2
      const f = footprint(rock)
      // Sample a broad front with pockets of debris around older blocks.
      // Expand the search on crowded ground, then fall back beyond the rim.
      const anchor = footprints[Math.floor(place() * Math.min(1 + large, footprints.length))]
      for (let j = 0; j <= 100; j++) {
        const angle = place() * 2 * Math.PI
        const r =
          size *
          (0.56 + spacing / 103) *
          (0.45 + 0.45 * Math.sqrt(large + 1)) *
          (1 + j / 65) *
          Math.sqrt(place())
        f.x = r * Math.cos(angle)
        f.z = r * Math.sin(angle) * (flow ? 0.63 : 0.83) + skew * f.x
        if (index > 0 && j < 35 && place() < 0.71) {
          const d = (anchor.radius + f.radius) * (0.76 + place() * (0.51 + spacing / 87))
          f.x = anchor.x + Math.cos(angle) * d
          f.z = anchor.z + Math.sin(angle) * d
        }
        if (j === 100) {
          f.x = Math.max(...footprints.map((b) => b.x + b.radius)) + 1.01 * f.radius
          f.z = 0
        }
        if (!footprints.some((b) => intersects(f, b))) break
      }
      footprints.push(f)
      rock.position.set(f.x, 0, f.z)
      group.add(rock)
    }
  }
  return group
}
