import { random, noiseField, clamp } from '../../atlas/paint.js'
import { tau } from '../../atlas/field.js'

export const reliefDefaults = { rubble: 0, ridge: 0, ridgeAngle: 0, impacts: 52, basin: 0.33, wear: 0.4 }

// Surface nets. A cell with crossings contributes one vertex at their
// centroid. Each crossed grid edge joins four cells into an oriented quad.
// The sample volume includes a border of empty cells on all sides.
function surface(field, nx, ny, nz, step) {
  const stride = [1, nx, nx * ny]
  const cells = new Int32Array(field.length)
  const points = [],
    faces = []
  const offsets = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1]
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const cell = i + nx * (j + ny * k)
        let mask = 0
        for (let v = 0; v < 8; v++) if (field[cell + offsets[v]] > 0) mask |= 1 << v
        if (!mask || mask === 255) continue
        const q = [0, 0, 0]
        let count = 0
        for (let axis = 0; axis < 3; axis++) {
          const bit = 1 << axis
          for (let v = 0; v < 8; v++) {
            if (v & bit || !(((mask >> v) ^ (mask >> (v + bit))) & 1)) continue
            const a = field[cell + offsets[v]],
              b = field[cell + offsets[v + bit]]
            q[axis] += a / (a - b)
            q[0] += v & 1
            q[1] += (v >> 1) & 1
            q[2] += v >> 2
            count++
          }
        }
        const id = points.length
        cells[cell] = id
        points.push([
          (i + q[0] / count - (nx - 1) / 2) * step,
          (j + q[1] / count - (ny - 1) / 2) * step,
          (k + q[2] / count - (nz - 1) / 2) * step,
        ])
        for (let axis = 0; axis < 3; axis++) {
          if (!((mask ^ (mask >> (1 << axis))) & 1)) continue
          const u = stride[(axis + 1) % 3],
            v = stride[(axis + 2) % 3]
          const a = cells[cell - u],
            b = cells[cell - u - v],
            c = cells[cell - v]
          if (mask & 1) faces.push(id, a, b, id, b, c)
          else faces.push(id, c, b, id, b, a)
        }
      }
  return { points, faces }
}

// Distances in units of half the nominal breadth. Deposit each compact
// metaball only into its own bounding box. At one radius its density is 1/8.
function baseMesh(seed, p) {
  const a = p.elongation
  const step = 0.021 * Math.cbrt(a)
  const hx = Math.ceil((a + 0.65) / step),
    hy = Math.ceil(1.65 / step),
    nx = 2 * hx + 1,
    ny = 2 * hy + 1
  const field = new Float32Array(nx * ny * ny)
  const neck = (x) => 1 - p.waist * Math.exp(-32 * (x + 0.09) ** 2)
  const core = 1 - 0.28 * p.rubble
  for (let i = 0; i < nx; i++) {
    const x = ((i - hx) * step) / a,
      b = neck(x)
    for (let j = 0; j < ny; j++) {
      const y = (j - hy) * step
      for (let k = 0; k < ny; k++) {
        const z = (k - hy) * step
        const d2 = (x * x + (y * y + z * z) / (b * b)) / (core * core)
        const f = Math.max(0, 1 - 0.5 * d2)
        field[i + nx * (j + ny * k)] = f * f * f - 0.125
      }
    }
  }
  const rand = random(seed ^ 0x91d7)
  for (let t = 0; p.rubble > 0 && t < Math.round(270 * a); t++) {
    const x = 2 * rand() - 1,
      phi = tau * rand()
    const r = p.rubble * (t < 32 * a ? 0.21 + 0.24 * rand() ** 2 : 0.063 + 0.135 * rand() ** 2)
    // Keep the centre on the reduced core even at the neck and tips.
    const b = core * Math.sqrt(1 - x * x) * neck(core * x)
    const cx = hx + (x * a * core) / step,
      cy = hy + (b * Math.cos(phi)) / step,
      cz = hy + (b * Math.sin(phi)) / step
    const support = (Math.SQRT2 * r) / step
    for (let k = Math.max(0, Math.ceil(cz - support)); k <= Math.min(ny - 1, cz + support); k++)
      for (let j = Math.max(0, Math.ceil(cy - support)); j <= Math.min(ny - 1, cy + support); j++)
        for (let i = Math.max(0, Math.ceil(cx - support)); i <= Math.min(nx - 1, cx + support); i++) {
          const f = 1 - ((i - cx) ** 2 + (j - cy) ** 2 + (k - cz) ** 2) / support ** 2
          if (f > 0) field[i + nx * (j + ny * k)] += f * f * f
        }
  }
  return surface(field, nx, ny, ny, step)
}

function impacts(seed, p, points) {
  const rand = random(seed ^ 0xa0b5),
    pits = []
  for (let i = 0; i < p.impacts; i++) {
    // Start with a large basin on one shoulder. A smaller impact can
    // cut its rim. Later events keep the same order as the count grows.
    const first = i === 0,
      x = first ? 0.18 + rand() * 0.3 : 2 * rand() - 1
    const angle = first ? 1.04 + rand() * 0.94 : tau * rand()
    const b = Math.sqrt(1 - x * x)
    let u = x * p.elongation,
      v = b * Math.cos(angle),
      w = b * Math.sin(angle)
    if (i === 1) {
      const primary = pits[0]
      u = primary.x - primary.r * 0.83
      v = primary.y + primary.r * 0.35
      w = primary.z
    }
    let center,
      best = Infinity
    for (let j = 0; j < points.length; j++) {
      const point = points[j]
      const d = (point[0] - u) ** 2 + (point[1] - v) ** 2 + (point[2] - w) ** 2
      if (d < best) {
        best = d
        center = point
      }
    }
    const r = p.basin * (first ? 1 : i === 1 ? 0.36 : 0.105 + 0.47 * rand() ** 4)
    pits.push({ x: center[0], y: center[1], z: center[2], r, wear: p.wear * (0.5 + 0.5 * rand()) })
  }
  return pits
}

export function impactHeight(height, d, r, wear) {
  const bowl = Math.max(0, 1 - d * d)
  const rim = Math.exp(-(((d - 1) / (0.14 + 0.16 * wear)) ** 2))
  const preserved = 1 - 0.87 * wear
  return height * (1 - 0.88 * preserved * clamp(bowl * 4)) + r * preserved * (0.084 * rim - 0.34 * bowl)
}

export function shape(seed, p) {
  const mesh = baseMesh(seed, p)
  const n = noiseField(seed),
    a = p.elongation
  const angle = (p.ridgeAngle * Math.PI) / 180
  const pits = impacts(seed, p, mesh.points)
  // Cull impacts by long-axis slice before evaluating local chord distances.
  const slices = Array.from({ length: 128 }, (_, i) => {
    const x = ((i + 0.5) / 64) * (a + 1) - (a + 1)
    return pits.filter((c) => Math.abs(c.x - x) < 1.8 * c.r + (a + 1) / 128)
  })
  for (const point of mesh.points) {
    const [x, y, z] = point
    const f = n(1.5 * x, 1.5 * y, 1.5 * z)
    let h = 0.24 * f
    for (let freq = 3; freq < 104; freq *= 2) h += (0.39 * n(x * freq, y * freq, z * freq)) / freq
    h *= p.rough
    if (p.ridge) {
      const band = x * Math.sin(angle) + y * Math.cos(angle) + 0.115 * f + 0.028 * n(5 * x, 5 * y, 5 * z)
      const crest = Math.exp(-9 * Math.abs(band))
      const shoulder = Math.exp(-14 * Math.abs(band - 0.19 - 0.06 * f))
      h += p.ridge * (0.183 * crest + 0.066 * shoulder) * (1 + 0.4 * n(3 * x, 3 * y, 3 * z))
    }
    for (const c of slices[Math.floor(64 * (1 + x / (a + 1)))]) {
      const d2 = (x - c.x) ** 2 + (y - c.y) ** 2 + (z - c.z) ** 2
      if (d2 < 3.24 * c.r * c.r) h = impactHeight(h, Math.sqrt(d2) / c.r, c.r, c.wear)
    }
    const length = Math.hypot(x / a, y, z)
    const delta = Math.max(-0.55, h / length)
    point[0] += (delta * x) / a
    point[1] += delta * y
    point[2] += delta * z
  }
  return { ...mesh, pits }
}

// Generate absolute values around the preset so repeated seed edits
// cannot drift. Return only shape fields to preserve the user's other inputs.
export function varyShape(seed, base) {
  const rand = random(Math.imul(seed ^ 0x3718, 0x9e3779b1))
  const range = (lo, hi) => lo + (hi - lo) * rand()
  const slider = (v, lo = 0, hi = 1) => Math.round(Math.max(lo, Math.min(hi, v)) * 100) / 100
  return {
    elongation: slider(1 + (base.elongation - 1) * range(0.48, 1.65), 1, 9),
    waist: slider(base.waist * range(0.38, 1.52) + range(0, 0.08), 0, 0.75),
    rubble: slider(base.rubble ? range(0.56, 1) : rand() < 0.23 ? range(0.08, 0.44) : 0),
    ridge: slider(base.ridge ? range(0.58, 1) : rand() < 0.4 ? range(0.12, 0.7) : 0),
    ridgeAngle: Math.round(range(-68, 68)),
    rough: slider(base.rough * range(0.53, 1.48)),
    impacts: Math.round(Math.min(220, base.impacts * range(0.45, 1.53))),
    basin: slider(base.basin * range(0.54, 1.4), 0.12, 0.75),
    wear: slider(base.wear * range(0.26, 2.1)),
  }
}
