// Seeded arcs in body space. Families share an orientation, with smaller
// splays branching from the same stress direction. No drainage dependency.
import { random, clamp, noiseField } from '../../atlas/paint.js'
import { featureIndex } from './features.js'

const unit = (v) => {
  const d = Math.hypot(...v)
  return v.map((x) => x / d)
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const smooth = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t))
export function fractures(p, radiusM) {
  const rng = random(p.landSeed ^ p.featureSeed ^ 0x25f37)
  const noise = noiseField(p.landSeed ^ 0x803c)
  const records = [],
    segments = []
  for (let id = 0; id < 2 * p.fracturePct; id++) {
    const latitude = 2 * rng() - 1,
      longitude = 2 * Math.PI * rng()
    const r = Math.sqrt(1 - latitude ** 2)
    const centre = [r * Math.cos(longitude), latitude, r * Math.sin(longitude)]
    const east = unit(cross(centre, [0, 1, 0]))
    const bearing = (id % 3) * 1.05 + 0.88 * (rng() - 0.5)
    const along = cross(east, centre).map((v, i) => v * Math.sin(bearing) + east[i] * Math.cos(bearing))
    const normal = cross(centre, along)
    const length = 0.36 + 1.86 * rng() ** 2,
      steps = Math.ceil(length / 0.016)
    const bend = (rng() - 0.5) * 0.36
    const spread = 0.002 + 0.006 * rng()
    const count = 1 + Math.floor(3 * rng())
    for (let j = 0; j < count; j++) {
      const widthM = Math.min(13500, radiusM * spread) * (j ? 0.5 : 1)
      const depthM = (0.04 + 0.13 * rng()) * p.peakKm * 1000 * (j ? 0.6 : 1)
      const curve = []
      const trace = { id: id * 3 + j, group: id, curve, widthM, depthM }
      const offset = j ? (j === 1 ? 1 : -1) * (0.016 + 0.065 * rng()) : 0
      const start = j ? Math.floor(0.37 * steps * rng()) : 0,
        end = j ? steps - Math.floor(0.35 * steps * rng()) : steps
      for (let k = start; k <= end; k++) {
        const t = (k / steps - 0.5) * length
        const lateral =
          t * t * bend +
          0.021 * noise(5 * t, id, 0) +
          0.0035 * noise(23 * t, id, 3) +
          offset * (1 + 0.44 * noise(6 * t, id, j))
        const b = unit(centre.map((x, i) => x * Math.cos(t) + along[i] * Math.sin(t) + normal[i] * lateral))
        const a = curve.at(-1)
        if (a) {
          const d = b.map((v, i) => v - a[i]),
            len = Math.hypot(...d)
          segments.push({ a, d, len, index: curve.length - 1, trace, radius: len + (1.8 * widthM) / radiusM })
        }
        curve.push(b)
      }
      records.push(trace)
    }
  }
  const near = featureIndex(
    segments,
    (s) => s.a,
    (s) => s.radius,
  )
  function sample(up) {
    let groove = 0,
      banks = 0,
      stain = 0
    // Evaluate both banks at the closest point of a whole trace. A bank
    // around each individual segment would leave rings at shared endpoints.
    let closest
    for (const { a, d, len, index, trace } of near(up)) {
      const { widthM } = trace
      const x = up[0] - a[0],
        y = up[1] - a[1],
        z = up[2] - a[2]
      const t = clamp((x * d[0] + y * d[1] + z * d[2]) / (len * len))
      const u = (Math.hypot(x - t * d[0], y - t * d[1], z - t * d[2]) * radiusM) / widthM
      if (u >= 1.8) continue
      closest ??= new Map()
      if (u < (closest.get(trace)?.u ?? Infinity)) closest.set(trace, { u, k: index + t })
    }
    if (!closest) return { fractureM: 0, stain: 0 }
    for (const [trace, { u, k }] of closest) {
      const { depthM, curve } = trace
      const fade = smooth(Math.min(k, curve.length - 1 - k) / 4) * smooth((1.8 - u) / 0.6)
      groove = Math.max(groove, depthM * fade * Math.exp(-9 * u * u))
      banks = Math.max(banks, depthM * 0.55 * fade * Math.exp(-14 * (u - 0.63) ** 2))
      stain = Math.max(
        stain,
        fade * (0.55 + 0.43 * noise(k * 0.13, trace.group, 0)) * Math.exp(-1.15 * u * u),
      )
    }
    return { fractureM: banks - groove, stain }
  }
  return { sample, records, nearby: (up, extent) => [...new Set(near(up, extent).map((s) => s.trace))] }
}
