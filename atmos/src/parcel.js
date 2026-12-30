import { decks, frozen, heightKm, retained } from './decks.js'
import { launchLayer } from './source.js'
import { carrier } from './gases.js'
// SI internally. Constant heat capacities and ideal mixtures. Saturation
// over liquid water follows Bolton. Methane uses Clausius-Clapeyron.
export const Rd = 287.05,
  cp = 1004.67,
  Lv = 2.501e6,
  epsilon = 0.622,
  K = 273.15
export const saturation = (T) => 611.2 * Math.exp((17.67 * (T - K)) / (T - 29.65))
const earth = { Rd, cp, Lv, epsilon, saturation, min: 235.15, rho: 1000 }
export function medium(p) {
  const methane = p.liquid === 'methane'
  if (frozen(p)) {
    // Representative sublimation enthalpy at 72 K. Keep Titan's liquid
    // curve separate from deposition in a cold H2/He atmosphere.
    return {
      ...carrier(p),
      Lv: 9700 / 0.0160425,
      min: 54,
      rho: 492,
      saturation: (T) => 11690 * Math.exp((9700 / 8.31446) * (1 / 90.67 - 1 / T)),
    }
  }
  if (p.blend) {
    const gas = carrier(p)
    return methane ? { ...medium({ ...p, blend: undefined, mix: 0 }), ...gas } : { ...earth, ...gas }
  }
  const a = p.mix / 100
  if (p.carrier === 'hydrogen') {
    const mass = 2.016 * (1 - a) + 4.003 * a
    return {
      ...earth,
      Rd: 8314.46 / mass,
      cp: (1000 * (28.84 * (1 - a) + 20.79 * a)) / mass,
      epsilon: 18.015 / mass,
    }
  }
  if (!methane && !a) return earth
  // Molar mass (g/mol), molar heat capacity (J/mol/K)
  const [M1, C1, M2, C2] = methane
    ? [28.0134, 29.1, 39.948, 20.8]
    : [8314.46 / Rd, (cp * 8.31446) / Rd, 44.01, 37.1]
  const mass = M1 * (1 - a) + M2 * a
  const gas = { Rd: 8314.46 / mass, cp: (1000 * (C1 * (1 - a) + C2 * a)) / mass }
  if (!methane) return { ...earth, ...gas, epsilon: 18.015 / mass }
  return {
    ...gas,
    epsilon: 16.0425 / mass,
    Lv: 8519 / 0.0160425,
    min: 90.67,
    rho: 450,
    saturation: (T) => 11690 * Math.exp((8519 / 8.31446) * (1 / 90.67 - 1 / T)),
  }
}
export const ratio = (p, e, gas = earth) => (gas.epsilon * e) / (p - e)
const virtual = (T, r, gas) => (T * (1 + r / gas.epsilon)) / (1 + r)
export const dry = (T, p, p0, gas = earth) => T * (p / p0) ** (gas.Rd / gas.cp)
export function lcl(T, p0, rh, gas = earth) {
  const e = rh * gas.saturation(T)
  if (rh === 1) return p0
  let lo = p0 * 0.25,
    hi = p0
  for (let i = 0; i < 50; i++) {
    const p = (lo + hi) / 2
    if (gas.saturation(dry(T, p, p0, gas)) > (e * p) / p0) hi = p
    else lo = p
  }
  return (lo + hi) / 2
}
function moistSlope(T, p, gas) {
  const { Rd, cp, Lv, epsilon, saturation } = gas
  const r = ratio(p, saturation(T), gas)
  return (Rd * T + Lv * r) / (p * (cp + (Lv ** 2 * r * epsilon) / (Rd * T * T)))
}
export function moist(T, p, next, gas = earth) {
  const dp = next - p
  const a = moistSlope(T, p, gas)
  const b = moistSlope(T + (a * dp) / 2, p + dp / 2, gas)
  const c = moistSlope(T + (b * dp) / 2, p + dp / 2, gas)
  const d = moistSlope(T + c * dp, next, gas)
  return T + (dp * (a + 2 * b + 2 * c + d)) / 6
}

export function heating(s) {
  const incoming = s.flux * Math.sin((s.sun * Math.PI) / 180)
  const absorbed = incoming * (1 - (s.albedo ?? 20) / 100)
  const stellar = (absorbed * (s.solar ?? 0)) / 100
  return { incoming, absorbed, stellar, total: s.heat + stellar }
}

// Layered profiles are optional. Keep the original inversion for v1 arrays.
export function atmosphere(s, layers) {
  const gas = medium(s),
    methane = s.liquid === 'methane'
  const ground = methane ? s.temp : K + s.temp
  const min = frozen(s) ? 49 : methane ? 75 : 193
  function temp(z) {
    const h = z / 1000,
      t = layers ? Math.min(h, layers.trop) : h
    const bl = layers ? Math.min(t, layers.mixed) : 0
    const cap = (methane ? 1 : 4) * Math.min(1, Math.max(0, t - s.cap) * 2)
    const lapse = layers
      ? s.lapse * (t - bl) + bl * ((0.85 * s.gravity * 1000) / gas.cp)
      : s.lapse * Math.min(s.cap, t)
    return Math.max(
      min,
      ground -
        lapse +
        cap +
        (h - t) * (methane ? 0.1 : 0.7) +
        (layers?.upper ?? 0) * Math.min(1, Math.max(0, h - (layers?.mixed ?? 0)) / 2),
    )
  }
  function humidity(z) {
    if (!layers) return s.rh / 100
    const above = Math.max(0, z / 1000 - layers.mixed)
    return (layers.aloft + (s.rh - layers.aloft) * Math.exp(-above / 1.3)) / 100
  }
  function density(p, z) {
    const T = temp(z)
    const e = Math.min(0.95 * p, humidity(z) * gas.saturation(T))
    return p / (gas.Rd * virtual(T, ratio(p, e, gas), gas))
  }
  function next(p, mid, dz) {
    return p * Math.exp((-s.gravity * dz * density(p, mid)) / p)
  }
  return { temp, humidity, density, next }
}

export function pressureAt(profile, dz, z) {
  if (profile.length === 1) return profile[0].p
  const q = Math.min(profile.length - 1, Math.max(0, z / dz))
  const j = Math.min(profile.length - 2, Math.floor(q))
  return profile[j].p * (profile[j + 1].p / profile[j].p) ** (q - j)
}

export function column(s, dz = 25, layers = null) {
  if (!Number.isFinite(dz) || dz < 1 || dz > 100) throw Error('Invalid integration step')
  const domain = s.deck ? heightKm(s) * 1000 : 14000
  // Bound integration work on very tall columns. The fine and regional
  // solvers retain their original vertical sample counts.
  if (s.deck) dz *= heightKm(s) / 16
  const band = decks[s.deck]?.band
  const kept = retained(s) / 100
  const gas = medium(s)
  const { Rd, cp, saturation } = gas
  const methane = s.liquid === 'methane'
  const ground = methane ? s.temp : K + s.temp,
    p0 = s.pressure * 100,
    g = s.gravity,
    rh = s.rh / 100
  const e = rh * saturation(ground),
    r0 = ratio(p0, e, gas)
  const density = p0 / (Rd * virtual(ground, r0, gas))
  const forced = Math.max(0, s.lift * 1000 + (s.vertical ?? 0) * 600)
  const power = heating(s)
  const source = launchLayer(s, density)
  const energy = (power.total * 900) / source.massKgM2
  const T0 = ground + energy / cp
  const dew = methane
    ? 1 / (1 / 90.67 - (8.31446 / (frozen(s) ? 9700 : 8519)) * Math.log(e / 11690))
    : (243.5 * Math.log(e / 611.2)) / (17.67 - Math.log(e / 611.2))
  const baseP = lcl(T0, p0, e / saturation(T0), gas),
    baseT = dry(T0, baseP, p0, gas)
  const airProfile = atmosphere(s, layers)
  const env = airProfile.temp
  const profile = []
  let p = p0,
    T = T0,
    base = baseP === p0 ? 0 : null,
    top = null,
    stop = 'Domain limit',
    work = 0
  for (let z = 0; z <= domain; z += dz) {
    if (z) {
      const old = p
      p = airProfile.next(p, z - dz / 2, dz)
      if (p >= baseP) T = dry(T0, p, p0, gas)
      else if (old >= baseP) {
        base = z - dz + (dz * Math.log(baseP / old)) / Math.log(p / old)
        T = moist(baseT, baseP, p, gas)
      } else T = moist(T, old, p, gas)
    }
    const ambient = env(z),
      vapor = Math.min(r0, ratio(p, saturation(T), gas))
    const air = virtual(
      ambient,
      ratio(p, Math.min(0.95 * p, airProfile.humidity(z) * saturation(ambient)), gas),
      gas,
    )
    const buoyancy = g * (virtual(T, vapor, gas) / air - 1)
    // Momentum and entrainment are omitted. Allow a warm launch without lift.
    if (top === null) {
      if (T <= gas.min) {
        const last = profile.at(-1)
        top = last ? z - (dz * (gas.min - T)) / (last.T - T) : 0
        stop = frozen(s) ? 'Methane frost limit' : 'Liquid model limit'
        if (base !== null && base > top) base = null
      } else if (z >= forced && buoyancy <= 1e-7) {
        const last = profile.at(-1)
        top = forced
        if (last && last.buoyancy > 0)
          top = Math.max(top, z - dz + (dz * last.buoyancy) / (last.buoyancy - buoyancy))
        stop = top > forced + 1 ? 'Neutral buoyancy' : 'End of forced lift'
      }
    }
    if (layers && top === null && z >= layers.trop * 1000) {
      top = layers.trop * 1000
      stop = 'Tropopause'
    }
    if (band && p <= band[0] * 1e5) {
      const last = profile.at(-1)
      const edge = last ? z - dz + (dz * Math.log((band[0] * 1e5) / last.p)) / Math.log(p / last.p) : 0
      if (top === null || edge < top) {
        top = edge
        stop = 'Deck pressure limit'
      }
    }
    if (z && (top === null || z <= top)) work += Math.max(0, buoyancy) * dz
    // Diagnostic proxy only. Pseudoadiabatic ascent removes condensate.
    const water = ((Math.max(0, r0 - vapor) * (p - saturation(T))) / (Rd * T)) * kept
    profile.push({ z, p, T, ambient, buoyancy, vapor, water })
    if (
      (band && p <= band[0] * 1e5) ||
      T <= gas.min ||
      (top !== null && base !== null && z >= Math.max(top, base) + 500)
    )
      break
  }
  top ??= profile.at(-1).z
  if (layers && top > layers.trop * 1000) {
    top = layers.trop * 1000
    stop = 'Tropopause'
  }
  if (band && base !== null && baseP > band[1] * 1e5) {
    // A local pressure anomaly can put launch just below the layer.
    const i = profile.findIndex((row) => row.p <= band[1] * 1e5)
    base = i < 0 ? null : profile[i].z
  }
  if (band && base !== null && base >= top) base = null
  const depth = base === null ? 0 : Math.max(0, top - base)
  let path = 0
  if (depth > 0)
    for (let i = 1; i < profile.length; i++) {
      const a = profile[i - 1],
        b = profile[i]
      const lo = Math.max(a.z, base),
        hi = Math.min(b.z, top)
      if (hi <= lo) continue
      const f = (0.5 * (lo + hi) - a.z) / dz
      path += (hi - lo) * (a.water + f * (b.water - a.water))
    }
  const topP = pressureAt(profile, dz, top)
  const tau = (3 * path) / (2 * gas.rho * s.radius * 1e-6)
  const free = depth ? Math.max(0, top - Math.max(base, forced)) / depth : 0
  const kind = !depth
    ? 'Clear air'
    : depth < 350
      ? 'Shallow layer'
      : free > 0.68
        ? 'Buoyant tower'
        : free > 0.15
          ? 'Convective cloud'
          : 'Forced layer'
  return {
    profile,
    dew,
    base,
    baseP: band && base !== null ? Math.min(baseP, band[1] * 1e5) : baseP,
    baseT,
    top,
    topP,
    depth,
    work,
    path,
    tau,
    free,
    kind,
    stop,
    dz,
    density,
    source,
    power,
    forced,
    energy,
    deltaT: energy / cp,
    liquidDensity: gas.rho,
    retainedPercent: retained(s),
  }
}
