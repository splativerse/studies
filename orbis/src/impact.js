import { classify, surface, defaults } from './model.js'
export const recipes = {
  'Moon-forming analogue': [0.9, 32, 0.1, 0.12, 32, 0.3, 11, 2, 45, 30, 90],
  'Metal-rich impactor': [0.85, 30, 0.2, 0.2, 68, 0, 13, 6, 35, 50, 80],
  'Icy delivery': [0.7, 28, 0.1, 0.08, 18, 35, 9, 1, 60, 2, 65],
  'Mantle stripping': [0.18, 35, 0.1, 0.06, 30, 0, 18, 68, 5, 0, 100],
  'Twin embryos': [0.5, 27, 1, 0.5, 38, 2, 8, 4, 70, 5, 50],
}
export const fields = {
  aMass: ['Target mass', 0.01, 3, 0.01, ' M⊕'],
  aMetal: ['Metal in dry solids', 0, 80, 1],
  aWater: ['Water by mass', 0, 60, 0.1],
  bMass: ['Impactor mass', 0.01, 3, 0.01, ' M⊕'],
  bMetal: ['Metal in dry solids', 0, 80, 1],
  bWater: ['Water by mass', 0, 60, 0.1],
  speed: ['Contact speed', 2, 40, 0.5, ' km/s'],
  strip: ['Silicate ejected', 0, 90, 1],
  retain: ['Water retained', 0, 100, 1],
  mix: ['Retained water in mantle', 0, 100, 1],
  sink: ['Impactor metal to core', 0, 100, 1],
  heat: ['Kinetic energy to silicate heat', 0, 100, 1],
  weakening: ['Lid weakening if hydrated', 0, 50, 1],
}
export const preset = (name) =>
  Object.fromEntries(Object.keys(fields).map((k, i) => [k, [...recipes[name], 25, 20][i]]))
export function validateImpact(o) {
  const result = {}
  for (const [k, [, low, high]] of Object.entries(fields)) {
    if (!Number.isFinite(o[k]) || o[k] < low || o[k] > high) throw Error('Invalid collision input')
    result[k] = o[k]
  }
  return result
}
export function collision(q) {
  const parts = (k) => {
    const mass = q[k + 'Mass'],
      water = (mass * q[k + 'Water']) / 100,
      metal = ((mass - water) * q[k + 'Metal']) / 100
    return { mass, water, metal, rock: mass - water - metal }
  }
  const target = parts('a'),
    impactor = parts('b')
  const total = target.mass + impactor.mass
  const incoming = target.rock + impactor.rock
  const ejecta = (incoming * q.strip) / 100
  const silicate = incoming - ejecta
  const water = (target.water + impactor.water) * (q.retain / 100)
  const mixedWater = water * (q.mix / 100),
    outerWater = water * (1 - q.mix / 100)
  const mixedMetal = impactor.metal * (1 - q.sink / 100)
  const core = target.metal + (impactor.metal * q.sink) / 100
  const mantle = silicate + mixedMetal + mixedWater
  const mass = core + mantle + outerWater
  // (km/s)² is numerically MJ/kg. Energy available is a diagnostic, not a retention law.
  const specific = ((0.5 * target.mass * impactor.mass) / total ** 2) * q.speed ** 2
  const dose = (specific * total * q.heat) / 100 / silicate
  const impact = {
    target,
    impactor,
    core,
    mantle,
    silicate,
    mixedMetal,
    mixedWater,
    outerWater,
    ejecta,
    escapedWater: target.water + impactor.water - water,
    specific,
    dose,
    water,
  }
  const p = { ...defaults, gas: 0, solids: mass, ice: (100 * outerWater) / mass }
  const temp = 278.3 * 0.7 ** 0.25
  const body = {
    ...classify(mass, 0, water / mass, temp),
    mass,
    core: mass,
    fraction: 0,
    gas: 0,
    temp,
    age: 4500,
  }
  const baseline = surface(p, body, false)
  // Compare a weakened shell at a common age, holding heat and stress fixed.
  const shell = surface(
    { ...p, strength: p.strength / (mixedWater > 0 ? 1 - q.weakening / 100 : 1) },
    body,
    false,
  )
  return { impact, p, body, shell, baseline }
}
