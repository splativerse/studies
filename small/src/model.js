import { clamp, random, blend } from '../../atlas/paint.js'
import { stride, tau } from '../../atlas/field.js'
import { disk } from '../../orbis/src/rings.js'
import { ringFrame, ringLayout, varyBands } from './bands.js'
import { reliefDefaults } from './shape.js'
const rings = {
  node: 0,
  inclination: 0,
  density: 0.69,
  grain: 0.91,
  inner: 1.18,
  width: 1.08,
  gap: 0.06,
  thickness: 0.0002,
  depth: 1.3,
  age: 35,
  life: 120,
  feed: 0,
  opening: 21,
  hours: 0,
  contrast: 0.12,
}
const rock = {
  ...reliefDefaults,
  tilt: 0,
  km: 35,
  elongation: 1.5,
  waist: 0.08,
  rough: 0.6,
  metal: 0,
  carbon: 0,
  ice: 0,
  spin: 15,
  q: 2,
  e: 0.2,
  position: 40,
}
export const examples = {
  'Ice bands': { ...rings, ...varyBands(1729) },
  'Dust veil': {
    ...rings,
    density: 1.33,
    grain: 2.1,
    inner: 1.24,
    width: 1.65,
    depth: 0.22,
    life: 5,
    feed: 0.18,
    thickness: 0.045,
    gap: 0,
    opening: 13,
  },
  'Broken arcs': { ...rings, inner: 1.72, width: 0.35, gap: 0.16, contrast: 1, opening: 37 },
  'Carbon rubble': {
    ...rock,
    carbon: 0.95,
    km: 0.48,
    rubble: 0.94,
    rough: 0.46,
    impacts: 12,
    elongation: 1.19,
  },
  'Stony asteroid': rock,
  'Metal fragment': { ...rock, metal: 0.94, km: 0.025, elongation: 2.3, rough: 0.86 },
  'Large asteroid': { ...rock, km: 510, elongation: 1.09, rough: 0.17, waist: 0 },
  'Active comet': {
    ...rock,
    km: 4,
    elongation: 1.86,
    waist: 0.56,
    ice: 0.75,
    carbon: 0.84,
    q: 0.82,
    e: 0.86,
    position: 20,
  },
  'Oort cloud': { ...rock, km: 12, ice: 0.87, waist: 0.28, q: 1, e: 0.9999, position: 100 },
  Visitor: { ...rock, km: 0.23, elongation: 6, carbon: 0.67, rough: 0.43, q: 0.26, e: 1.2, position: 63 },
  'Ridged oblong': {
    ...rock,
    elongation: 2.18,
    ridge: 0.96,
    ridgeAngle: 5,
    waist: 0.04,
    rough: 0.32,
    impacts: 64,
    basin: 0.52,
    wear: 0.13,
    spin: 3,
    carbon: 0.37,
  },
  'Battered remnant': {
    ...rock,
    elongation: 1.32,
    rough: 0.22,
    waist: 0.02,
    impacts: 185,
    basin: 0.59,
    wear: 0.18,
    spin: 8,
    metal: 0.3,
  },
  'Loose aggregate': {
    ...rock,
    elongation: 1.9,
    waist: 0.31,
    km: 0.68,
    rough: 0.33,
    rubble: 1,
    carbon: 0.45,
    impacts: 5,
    basin: 0.28,
  },
}
export function orbit({ q, e, position, ice }) {
  // Fraction of the available true anomaly. Leave open orbits short of infinity.
  const limit = e < 1 ? Math.PI : Math.acos(-1 / e) - 0.001
  const anomaly = (position * limit) / 100
  const distance = (q * (1 + e)) / (1 + e * Math.cos(anomaly))
  const kelvin = 278 / Math.sqrt(distance)
  return {
    distance,
    kelvin,
    activity: ice * clamp((kelvin - 130) / 95),
    path: e < 1 ? 'Bound' : e === 1 ? 'Parabolic' : 'Hyperbolic',
  }
}
export function stock(p) {
  // One initial unit of bound material. The Roche estimate is a guide,
  // not a clipping plane for supplied dust.
  const { limit, mass } = disk({ ...p, source: 'impact', amount: 1, bound: 100, time: p.age })
  return { limit, stock: mass + p.feed * p.life * -Math.expm1(-p.age / p.life) }
}
export const periodHours = (r, density) =>
  Math.sqrt((3 * Math.PI * r ** 3) / (6.6743e-11 * density * 1000)) / 3600

// A radial sample stores normal optical depth. Its area integral becomes
// the weight of one annulus, independent of tessellation and viewing angle.
export const radialBins = 160,
  sectorCount = 144
export function layoutAt(p, seed, bins = radialBins) {
  const layout = ringLayout(p, seed, bins)
  if (!layout) return null
  const { x, z } = ringFrame(p)
  for (const moon of layout.moons) {
    moon.period = periodHours(moon.r, p.density)
    moon.angle = moon.phase + (tau * p.hours) / moon.period
    const u = moon.r * Math.cos(moon.angle),
      v = moon.r * Math.sin(moon.angle)
    moon.x = u * x[0] + v * z[0]
    moon.y = u * x[1] + v * z[1]
    moon.z = u * x[2] + v * z[2]
  }
  return layout
}

export function profile(p, seed, bins = radialBins, layout = layoutAt(p, seed, bins)) {
  const rand = random(seed),
    { stock: remaining } = stock(p)
  const dr = p.width / bins
  const phase = tau * rand()
  const tint = blend([0.89, 0.78, 0.62], [0.5, 0.34, 0.25], (p.grain - 1) * 0.6)
  return Array.from({ length: bins }, (_, i) => {
    const u = (i + 0.5) / bins,
      r = p.inner + dr * (i + 0.5)
    const stripe = 0.8 + 0.09 * Math.cos(71 * u + phase) + 0.14 * rand() + 0.09 * Math.sin(271 * u)
    // Retain the original two divisions for legacy recipes and dust.
    const base = u < 0.22 ? 0.13 + 0.1 * Math.sin(11 * u) : u < 0.67 ? 0.95 : 0.5
    const gap = Math.abs(u - 0.67) < p.gap / 2 || Math.abs(u - 0.88) < p.gap / 7
    const relativeDepth = layout ? layout.depths[i] : gap ? 0 : base * Math.min(1, u * 28, (1 - u) * 70)
    const depth = p.depth * remaining * stripe * relativeDepth
    // An inner edge leads its moon. The outer edge trails.
    const moon = layout?.moons.find((g) => i === g.start - 1 || i === g.end)
    const wake = moon ? moon.angle + (i < moon.start ? 0.19 : -0.19) : null
    const phase0 = phase + 1.7 * u + 0.09 * rand()
    return {
      r,
      dr,
      depth,
      wake,
      rgb: tint.map((v) => v * (0.78 + 0.2 * stripe)),
      phase: phase0 + (tau * p.hours) / periodHours(r, p.density),
    }
  })
}

export function modulation(p, angle, band) {
  const base = 1 + p.contrast * (0.72 * Math.cos(angle) + 0.28 * Math.cos(angle * 3))
  if (band?.wake == null) return base
  const d = angle + band.phase - band.wake
  // A windowed ripple with no mean term, even after multiplication by
  // the low-frequency arc profile. Keep the annular budget unchanged.
  return base * (1 + 0.58 * Math.sin(27 * d) * (0.5 + 0.5 * Math.cos(d)) ** 20)
}

// Atlas units are primary radii. Y follows the host spin axis.
// The index (radial bin, sector) is stable through time, including in gaps.
export function ringField(p, bands, sectors = sectorCount) {
  const rows = new Float32Array(bands.length * sectors * stride)
  const { x, z, normal } = ringFrame(p)
  const vertical = p.thickness ** 2
  let j = 0
  for (const band of bands) {
    const { r, dr, depth, rgb, phase } = band
    const radial = (0.61 * dr) ** 2,
      tangent = ((0.64 * tau * r) / sectors) ** 2
    for (let i = 0; i < sectors; i++, j += stride) {
      const a = (tau * i) / sectors,
        c = Math.cos(a + phase),
        s = Math.sin(a + phase)
      // Build covariance from three independently scaled orthogonal axes.
      const rx = c * x[0] + s * z[0],
        ry = c * x[1] + s * z[1],
        rz = c * x[2] + s * z[2]
      const tx = -s * x[0] + c * z[0],
        ty = -s * x[1] + c * z[1],
        tz = -s * x[2] + c * z[2]
      const [nx, ny, nz] = normal
      rows[j] = r * rx
      rows[j + 1] = r * ry
      rows[j + 2] = r * rz
      rows[j + 3] = radial * rx * rx + tangent * tx * tx + vertical * nx * nx
      rows[j + 4] = radial * rx * ry + tangent * tx * ty + vertical * nx * ny
      rows[j + 5] = radial * rx * rz + tangent * tx * tz + vertical * nx * nz
      rows[j + 6] = radial * ry * ry + tangent * ty * ty + vertical * ny * ny
      rows[j + 7] = radial * ry * rz + tangent * ty * tz + vertical * ny * nz
      rows[j + 8] = radial * rz * rz + tangent * tz * tz + vertical * nz * nz
      rows[j + 9] = ((depth * tau * r * dr) / sectors) * modulation(p, a, band)
      rows.set(rgb, j + 10)
      rows[j + 13] = 3
    }
  }
  return rows
}
