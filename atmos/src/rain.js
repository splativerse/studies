import { medium, K } from './parcel.js'

// Kessler-type warm liquid diagnostic. Optical extinction is converted
// back to condensed mass before applying a mixing-ratio threshold.
export function inventory(v) {
  const { n, sigma, state, params, step, origin } = v
  const gas = medium(params)
  const factor = (2 * state.liquidDensity * params.radius * 1e-6) / 3
  const supported = params.liquid === 'water' && !params.carrier && !params.blend && params.mix === 0
  let mass = 0,
    converted = 0,
    peak = 0
  const dv = step[0] * step[1] * step[2]
  for (let y = 0; y < n; y++) {
    const h = origin[1] + (y + 0.5) * step[1]
    const air = state.profile[Math.min(state.profile.length - 1, Math.max(0, Math.round(h / state.dz)))]
    const rho = air.p / (gas.Rd * air.T * (1 + air.vapor / gas.epsilon))
    for (let z = 0; z < n; z++)
      for (let x = 0; x < n; x++) {
        const liquid = factor * sigma[x + n * (y + n * z)]
        mass += liquid * dv
        peak = Math.max(peak, liquid)
        if (supported && air.T >= K && h >= state.base && h <= state.top)
          converted += Math.max(0, liquid - 0.001 * rho) * dv * (1 - Math.exp(-0.9))
      }
  }
  return { liquid_kg: mass, peak_g_m3: peak * 1000, warm_conversion_kg: supported ? converted : null }
}
