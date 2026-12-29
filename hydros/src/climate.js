// Dry gas is N2 plus one partner by mole. Vapor is added separately.
export const gases = { O2: 31.9988, CO2: 44.0095, H2: 2.01588, He: 4.0026, Ar: 39.948 }
export const climateFields = {
  pressure: ['Surface pressure', 'kPa', 0.2, 400, true],
  gasT: ['Gas temperature', 'K', 65, 450, true],
  mix: ['Partner fraction', '%', 0, 100],
  humidity: ['Relative humidity', '%', 0, 100],
  flux: ['Local stellar flux', 'W/m²', 0, 1600],
  albedo: ['Liquid albedo', '%', 0, 95],
  startT: ['Liquid start', 'K', 75, 1550, true],
  hours: ['Exposure', 'h', 0, 96],
  mixed: ['Mixed layer', 'm', 0.02, 10, true],
  pores: ['Trapped gas', 'vol %', 0, 35],
  initialIce: ['Initial solid', '%', 0, 100],
  bedDelta: ['Bed vs initial liquid', 'K', -40, 40],
  windAngle: ['Wind vs swell', '°', 0, 180],
  drag: ['Bed loss', '%', 0, 100],
}
export function climate(fluid) {
  const cold = fluid === 'methane'
  return {
    pressure: cold ? 147 : 101.3,
    gasT: cold ? 94 : 288,
    gas: 'O2',
    mix: cold ? 0 : 21,
    humidity: 72,
    flux: cold ? 9 : 180,
    albedo: 9,
    startT: { water: 293, sea: 288, brine: 261, methane: 94, oil: 293, basalt: 1450 }[fluid],
    hours: 2,
    mixed: 0.5,
    pores: 0,
    initialIce: 0,
    bedDelta: 0,
    windAngle: 0,
    drag: 20,
    packet: false,
  }
}
// freezing point, specific heat, heat of fusion, compact ice density, evaporation enthalpy
const constants = {
  water: [273.15, 4180, 333500, 917, 2.48e6],
  sea: [271.35, 3990, 333500, 917, 2.48e6],
  brine: [253, 3500, 285000, 950, 2.48e6],
  methane: [90.69, 3500, 58600, 492, 510000],
  oil: [null, 1900, 0, 0, 0],
  basalt: [null, 1200, 0, 0, 0],
}
const limit = (x, a, b) => Math.max(a, Math.min(b, x))
export function buoyancy(rho, solid, gas, pores) {
  const bulk = solid + (gas - solid) * pores * 0.01
  const threshold = solid <= rho ? 0 : gas >= rho ? null : (100 * (solid - rho)) / (solid - gas)
  return { bulk, threshold, floats: bulk < rho, freeboard: Math.max(0, 1 - bulk / rho) }
}
export function environment(p, waveHeat = 0) {
  const cold = p.fluid === 'methane'
  const [freeze, cp, fusion, solid, latent] = constants[p.fluid]
  const P = p.pressure * 1000,
    R = 8314.462618
  const dry = 28.0134 + (gases[p.gas] - 28.0134) * p.mix * 0.01,
    vapor = cold ? 16.043 : 18.015
  const sat = (T) =>
    !latent
      ? 0
      : cold
        ? 1e5 * 10 ** (3.9838 - 443.028 / (limit(T, 90.99, 189) - 0.49))
        : 611.2 * Math.exp((17.67 * (limit(T, 240, 373) - 273.15)) / (limit(T, 240, 373) - 29.65))
  const partial = Math.min(0.95 * P, sat(p.gasT) * p.humidity * 0.01)
  const layer = Math.min(p.depth, p.mixed)
  const event = p.event
  const added = event ? event.liquidKgM2 + event.solidKgM2 : 0
  const mass = p.rho * layer + added
  // Closed volatile inventory under a fixed 10 m headspace. Gas and bed are heat baths.
  const cap = 10,
    gasMass = (partial * vapor * cap) / (R * p.gasT),
    dryDensity = ((P - partial) * dry) / (R * p.gasT)
  const start = freeze ?? p.startT
  const rainHeat = event ? added * cp * (event.kelvin - start) - event.solidKgM2 * fusion : 0
  const initialHeat = (mass - added) * (cp * (p.startT - start) - (fusion * p.initialIce) / 100) + rainHeat
  let H = initialHeat,
    V = gasMass,
    net = 0,
    T = p.startT,
    frozen = 0
  const ledger = { stellar: 0, radiation: 0, air: 0, bed: 0, waves: 0 }
  const history = []
  const steps = 480,
    dt = (p.hours * 3600) / steps
  const airDensity = () => dryDensity + V / cap
  // Exchange is implicit in the vapor concentration for a fixed surface T.
  // H is relative to liquid at the transition. Vapor carries latent J/kg.
  let limited = false
  for (let i = 0; i <= steps; i++) {
    const m = mass + gasMass - V
    frozen = freeze ? limit(-H / (m * fusion), 0, 1) : 0
    T = start + (H / m + frozen * fusion) / cp
    if (i % 10 === 0)
      history.push({
        hours: (i * p.hours) / steps,
        T,
        liquid: m * (1 - frozen),
        solid: m * frozen,
        vapor: V,
      })
    if (i === steps) break
    const cover = iceFloat() * frozen
    const c = 0.0012 * p.wind * (1 - 0.85 * cover)
    const q = {
      waves: waveHeat,
      stellar: p.flux * (1 - (p.albedo * 0.01 * (1 - cover) + 0.65 * cover)),
      radiation: 0.96 * 5.670374419e-8 * (p.gasT ** 4 - Math.max(0, T) ** 4),
      air: c * airDensity() * 1000 * (p.gasT - T),
      bed: (2 * (p.startT + p.bedDelta - T)) / Math.max(1, p.depth),
    }
    const deltaV = limit(
      (((sat(T) * vapor) / (R * Math.max(1, T)) - V / cap) * c * dt) / (1 + (c * dt) / cap),
      -V,
      Math.max(0, m - 0.001 * mass),
    )
    const energy = (q.stellar + q.radiation + q.air + q.bed + q.waves) * dt - deltaV * latent
    // Bound the explicit heat step for extreme extrapolations. Flag affected runs.
    const scale = Math.min(1, (m * cp * 0.5) / Math.max(1e-20, Math.abs(energy)))
    if (scale < 1) limited = true
    for (const k in q) ledger[k] += q[k] * dt * scale
    V += deltaV * scale
    H += energy * scale
    net = dt ? (energy * scale) / dt : 0
  }
  function iceFloat() {
    return solid && buoyancy(p.rho, solid, airDensity(), p.pores).floats ? 1 : 0
  }
  const air = airDensity()
  const ice = solid ? buoyancy(p.rho, solid, air, p.pores) : null
  const last = history.at(-1)
  const cover = ice?.floats ? frozen : 0
  const bedIce = ice && !ice.floats ? last.solid / ice.bulk : 0
  const vaporPressure = ((V / cap) * R * p.gasT) / vapor
  const finalPressure = P - partial + vaporPressure
  const invalid =
    !!latent &&
    (sat(T) >= finalPressure ||
      T > (cold ? 189 : 373) ||
      T < (cold ? 77 : 235) ||
      sat(p.gasT) * p.humidity * 0.01 > P * 0.95)
  const gain = Object.values(ledger).reduce((a, b) => a + b, 0)
  const evaporation = V - gasMass
  const viscosity =
    p.mu *
    (freeze
      ? Math.exp(limit(-(0.023 * (T - { methane: 94, sea: 288, water: 293, brine: 261 }[p.fluid])), -2, 2))
      : 1)
  return {
    material: latent ? (cold ? 'CH4' : 'H2O') : p.fluid,
    air,
    pressurePa: finalPressure,
    net,
    T,
    freeze,
    ice,
    frozen,
    cover,
    bedIce,
    layer,
    invalid,
    limited,
    viscosity,
    history,
    ledger,
    added,
    rainHeat,
    evaporation,
    phaseJ: evaporation * latent - (last.solid - history[0].solid) * fusion,
    balanceJ: H - initialHeat + evaporation * latent - gain,
    inventory: mass + gasMass,
  }
}

// Small, data-only interchange. No dependency on another study at runtime.
export function validateEvent(e, fluid) {
  if (e?.tool !== 'Atmos precipitation' || e.version !== 1 || !['H2O', 'CH4'].includes(e.material))
    throw Error('Invalid precipitation file')
  if (
    fluid &&
    e.material !== (fluid === 'methane' ? 'CH4' : ['sea', 'water', 'brine'].includes(fluid) ? 'H2O' : null)
  )
    throw Error('Precipitation and liquid materials differ')
  for (const [k, a, b] of [
    ['kelvin', 65, 450],
    ['liquidKgM2', 0, 1000],
    ['solidKgM2', 0, 1000],
    ['impactJm2', 0, 1e6],
    ['durationS', 1, 1e6],
  ]) {
    if (!Number.isFinite(e[k]) || e[k] < a || e[k] > b) throw Error('Invalid precipitation ' + k)
  }
  if (!e.liquidKgM2 && !e.solidKgM2 && e.impactJm2) throw Error('Impact without precipitation')
}
