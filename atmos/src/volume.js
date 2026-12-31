import { SimplexNoise } from 'three/addons/math/SimplexNoise.js'
import { column } from './parcel.js'
import { check } from './model.js'

export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x))
export function stream(seed) {
  return () => {
    let n = (seed = (seed + 0x9e3779b9) >>> 0)
    n = Math.imul(n ^ (n >>> 16), 0x21f0aaad)
    n = Math.imul(n ^ (n >>> 15), 0x735a2d97)
    return ((n ^ (n >>> 15)) >>> 0) / 4294967296
  }
}

// Numeric overrides pin one stream while the weather seed changes.
// Pre-variation recipes retain their original dimensions.
export function variation(seed, p, site = 0) {
  const shapeSeed = ((p.shapeSeed ?? seed) + Math.imul(site, 0x78b5299d)) >>> 0
  const sizeSeed = ((p.sizeSeed ?? seed) + Math.imul(site, 0x7fb54cb1)) >>> 0
  const varied = p.seededSize || p.sizeSeed !== undefined
  const scale = varied ? 0.58 + 0.94 * stream(sizeSeed ^ 0x67b87623)() : 1
  return { shapeSeed, sizeSeed, scale, widthKm: p.width * scale }
}

// Cell centers in metres, Y up. Extinction is scalar and has no illumination
// or camera dependence. Clear profiles remain exactly empty.
export function cloud(seed, p, n = 80) {
  check(seed, p)
  if (!Number.isInteger(n) || n < 12 || n > 192) throw Error('Grid size must be 12–192')
  const state = column(p)
  const { depth, base, free, dz, profile } = state
  const form = variation(seed, p)
  const rand = stream(form.shapeSeed),
    noise = new SimplexNoise({ random: rand })
  const N = noise.noise3d.bind(noise)
  const width = form.widthKm * 1000
  const drift = p.shear * depth * 0.1 // 100 s of differential horizontal advection
  const angle = ((p.bearing ?? 0) * Math.PI) / 180
  const dx = drift * Math.cos(angle),
    dZ = drift * Math.sin(angle)
  const { eastM = 0, southM = 0, spread = 0 } = p.outflow ?? {}
  // Bound the outflow through the whole height range. Anchor the new
  // displacement at cloud base, and centre the grid on the swept volume.
  const extra = spread * (1.48 * width + 0.38 * depth)
  const extent = [
    1.48 * width + Math.abs(dx) + 0.38 * depth + Math.abs(eastM) + extra,
    Math.max(1.08 * depth, 1),
    1.36 * width + 0.22 * depth + Math.abs(dZ) + Math.abs(southM) + extra,
  ]
  const origin = [(eastM - extent[0]) / 2, (base ?? 0) - 0.04 * depth, (southM - extent[2]) / 2]
  const step = extent.map((x) => x / n)
  const sigma = new Float32Array(n ** 3)
  const model = { seed, form, params: { ...p }, n, extent, origin, step, sigma, state }
  if (!depth) return model
  const turbulence = p.texture / 100
  const puff = Array.from(
    { length: p.seededSize || p.shapeSeed !== undefined ? 4 + Math.floor(rand() * 10) : 8 },
    (_, i) => {
      const angle = rand() * Math.PI * 2,
        dist = i === 0 ? 0 : 0.18 + 0.19 * rand()
      return {
        x: dist * Math.cos(angle),
        z: dist * Math.sin(angle),
        height: i === 0 ? 0.99 : 0.3 + 0.6 * rand(),
        width: 0.13 + 0.13 * rand(),
      }
    },
  )
  const k = 3 / (2 * state.liquidDensity * p.radius * 1e-6)
  const change = depth / width
  const billow = clamp(0.18 + free * 0.8 + 0.3 * change)
  for (let y = 0; y < n; y++) {
    const h = ((y + 0.5) / n) * 1.08 - 0.04
    if (h <= 0 || h >= 1) continue
    const q = (base + h * depth) / dz,
      i = Math.floor(q)
    const w = profile[i].water + (profile[i + 1].water - profile[i].water) * (q - i)
    const opening = 1 + 0.18 * change * h
    const crown = clamp((h - 0.74) / 0.23) * free
    const t = clamp((h - 0.25) / 0.75)
    const blend = t * t * (3 - 2 * t)
    const dilation = 1 + spread * blend
    const scale = width * opening * (1 + 0.52 * crown) * dilation
    const yy = h * (0.42 + Math.min(change, 2.6))
    for (let z = 0; z < n; z++)
      for (let x = 0; x < n; x++) {
        const u = ((x + 0.5 - n * 0.5) * step[0] - dx * (h - 0.5) - eastM * (blend - 0.5)) / scale
        const v = ((z + 0.5 - n * 0.5) * step[2] - dZ * (h - 0.5) - southM * (blend - 0.5)) / scale
        const d = u * u + v * v
        if (d > 0.46) continue
        const low = N(u * 3.1, yy * 1.65, v * 3.1)
        const mid = N(7 * u, 3.7 * yy, 7 * v)
        const ripple = N(15 * u, 8 * yy, 15 * v) + 0.46 * N(31 * u, 17 * yy, 31 * v)
        let plumes = -4
        for (const cell of puff) {
          const dx = (u - cell.x) / cell.width,
            dz = (v - cell.z) / cell.width
          const top = h / cell.height
          const r = 1 - 0.82 * (dx * dx + dz * dz) - ((top - 0.34) / 0.64) ** 2
          plumes = Math.max(plumes, r)
        }
        const sheet = Math.min(1 - 3.5 * d, 1.16 - 1.48 * h + low * 0.54)
        const shape = (1 - billow) * sheet + billow * plumes
        const texture = (0.25 + turbulence) * (0.54 * low + 0.31 * mid + 0.17 * ripple)
        const rim = clamp(1.5 * (shape + texture - 0.07))
        const fade = clamp((1 - h) * 14) * clamp((0.46 - d) * 13)
        sigma[x + n * (y + n * z)] =
          (k * w * fade * rim * rim * clamp(0.56 + 0.26 * mid + 0.18 * low + 0.12 * ripple)) /
          (dilation * dilation)
      }
  }
  return model
}

// Integration over the vertical column gives optical depth. Atmospheric
// illumination is evaluated independently and never modifies these values.
export function overhead(v) {
  const { n, sigma, step } = v
  const tau = new Float32Array(n * n)
  for (let z = 0; z < n; z++)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) tau[x + n * z] += sigma[x + n * (y + n * z)] * step[1]
  return tau
}
