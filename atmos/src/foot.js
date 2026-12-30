// The column supplies a real saturation pressure. Width, curvature and
// edge erosion below are visual closures, independent of the fit budget.
import { atmosphere } from './parcel.js'
import { clamp } from './volume.js'

export function feedingRegion(v, radius, depth, base, x, z, dx, dz) {
  const { state, local, layers } = v
  const { source, baseP } = state
  const detached = source.source === 'pressure'
  const env = atmosphere(local, layers)
  const gradient = env.density(baseP, state.base) * local.gravity
  const height = Math.min(0.31 * depth, radius * 0.32 + 0.42 * source.equivalentDepthM)
  const spread = clamp(source.equivalentDepthM / radius)
  const width = radius * (detached ? 0.54 + 0.36 * spread : 0.85 + 0.1 * state.free)
  const spanPa = baseP * -Math.expm1((-gradient * height) / baseP)
  // Fit the core and overlapping shoulders in the moving frame.
  for (let j = 0; j < 13; j++) {
    const angle = (j * Math.PI) / 6
    const r = j ? 0.6 * width : 0
    const h = (height / depth) * (j ? (detached ? 0.55 : 0.35) + 0.06 * Math.cos(3 * angle) : 0.49)
    const size = width * (j ? 0.46 : 0.96)
    v.bodies.push({
      x: x + dx * h + r * Math.cos(angle),
      y: base + h * depth,
      z: z + dz * h + r * Math.sin(angle),
      length: size,
      width: size,
      slope: (dx * v.heading[0] + dz * v.heading[1]) / depth,
      vertical: Math.min(1.35 * h * depth, height * (j ? 0.42 : 0.74)),
    })
  }
  v.foot = { baseM: base, baseHpa: baseP / 100, spanHpa: spanPa / 100, radiusM: width, heightM: height }
  return { detached, width, spanPa, humidity: env.humidity }
}
