import { clamp, stream } from './volume.js'

// Positive parcel work is an energy scale, not a measured updraft.
// Spread only deep, freely rising water towers that reach a stable lid.
export function outflow(p, state, depth, wind, radius) {
  if (p.liquid !== 'water' || !depth || !['Tropopause', 'Neutral buoyancy'].includes(state.stop)) return null
  const cap = state.stop === 'Tropopause' ? 1 : clamp((state.top / 1000 - p.cap + 0.6) / 1.6)
  const strength =
    cap * clamp((state.work - 900) / 4000) * clamp((depth - 4200) / 4200) * clamp((state.free - 0.36) / 0.46)
  if (strength < 0.035) return null
  const velocity = wind + (p.shear * depth) / 1000
  const length = strength * (radius * 0.78 + Math.min(1.55 * radius, Math.abs(velocity) * 165))
  return { strength, length, velocity, direction: clamp(velocity / 8, -1, 1) }
}

// Independent high-resolution reference. Spread condensate into a thin,
// corrugated fan. Keep a local dome and a thicker turbulent underside.
export function crown(v, topX, topY, topZ, radius, depth, noise) {
  const { strength: f, length: L, direction: d } = v.anvil
  const {
    step,
    origin,
    n,
    sigma,
    heading: [ux, uz],
  } = v
  const rng = stream((v.params.shapeSeed ?? v.seed) + v.site * 179 + 372)
  const H = Math.min(depth * 0.058, radius * 0.16)
  const drift = d * 0.34 * L,
    extent = radius * 0.88 + L * 0.52
  const wide = radius * (0.47 + 0.57 * f) + (extent - radius * (0.47 + 0.57 * f)) * (1 - Math.abs(d))
  let before = 0,
    peak = 0
  for (const value of sigma) {
    before += value
    peak = Math.max(value, peak)
  }
  if (!peak) return
  let gainMass = 0
  for (let j = 0; j < n; j++) {
    const y = origin[1] + (j + 0.5) * step[1] - topY
    if (y < -3.5 * H || y > depth * 0.048) continue
    for (let k = 0; k < n; k++)
      for (let i = 0; i < n; i++) {
        const x = origin[0] + (i + 0.5) * step[0] - topX,
          z = origin[2] + (k + 0.5) * step[2] - topZ
        const a = x * ux + z * uz,
          b = z * ux - x * uz
        const u = (a - drift) / extent
        const t = d * u
        const r = b / (wide * (1 + 0.29 * t))
        const edge = 1 - u * u - r * r
        if (edge < -0.38) continue
        const l = y / H
        const rough =
          noise(4 * u, 3 * r, 0.74 * l) +
          0.53 * noise(u * 9, r * 12, 1.8 * l) +
          0.33 * noise(u * 17, r * 26, 3 * l)
        const streak = noise(3 * u, 16 * r + 1.3 * t, l * 4) + 0.4 * noise(6 * u, 32 * r, l * 7)
        const h = l + 0.82 + 0.26 * t * t + 0.17 * rough
        const underside = clamp(1 + (h < 0 ? 0.72 : 0) - 0.52 * t, 0.55, 1.9)
        const sheet = clamp(1.6 * (edge + 0.29 * rough - (h / underside) ** 2)) ** 2 * clamp((0.14 - l) * 2)
        const dome =
          clamp(1 - 8 * ((a / radius) ** 2 + (b / radius) ** 2) - 0.8 * (l + 0.21) ** 2 + 0.19 * rough) *
          clamp((depth * 0.048 - y) / (0.45 * H))
        const pos = i + n * (j + n * k)
        const plume =
          clamp(t * 1.6) * clamp(0.9 - r * r * 1.8 - (h / 0.78) ** 2) * clamp(1.36 - t) * clamp(streak + 0.35)
        const rho =
          peak * f * (sheet * (0.064 - 0.048 * t) * (0.85 + 0.41 * rough) + dome * 0.38 + plume * 0.093)
        const added = Math.max(0, rho - sigma[pos])
        sigma[pos] += added
        gainMass += added
      }
  }
  const gain = before / (before + gainMass)
  for (let i = 0; i < sigma.length; i++) sigma[i] *= gain
  // Candidate ribs for the fit. Bend in height and flare crosswind along
  // normalized downwind distance. These descriptors do not define the reference.
  const body = (a, b, y, length, width, vertical, extra = {}) =>
    v.bodies.push({
      x: topX + ux * a - uz * b,
      y: topY + y,
      z: topZ + uz * a + ux * b,
      length,
      width,
      vertical,
      slope: 0,
      ...extra,
    })
  for (let k = -7; k <= 7; k++) {
    const s = k / 8
    const length = extent * Math.sqrt(1 - s * s)
    body(drift, s * wide, -H * (0.66 + 0.17 * rng()), length, wide * 0.29, H * (1.28 + 0.48 * rng()), {
      bow: -H * (0.53 + 0.36 * rng()),
      flare: d * s * wide * 0.24,
      gradient: -d * 0.52,
    })
  }
  // Shorter features can fit the lobes beneath the outflow separately.
  for (let k = 0; k < 54; k++) {
    const angle = k * 2.4,
      u = 0.83 * Math.sin(angle),
      s = 0.76 * Math.cos(angle)
    body(
      drift + extent * u,
      wide * s * (1 + 0.29 * d * u),
      -H * (0.69 + rng()),
      extent * (0.16 + 0.26 * rng()),
      wide * 0.26,
      H * (0.5 + 0.95 * rng()),
      {
        bow: -H * (0.24 + 0.66 * rng()),
        flare: d * s * wide * 0.08,
        gradient: -d * 0.34,
      },
    )
  }
  body(0, 0, -H * 0.19, 0.49 * radius, 0.49 * radius, 1.28 * H)
}
