// Molecular mass in g/mol, representative gas Cp in J/(mol K).
// Constant-Cp ideal mixtures, as in the original binary carriers.
export const gases = {
  N2: ['Nitrogen', 'N₂', 28.0134, 29.12, '#19729c'],
  O2: ['Oxygen', 'O₂', 31.9988, 29.38, '#39b3af'],
  Ar: ['Argon', 'Ar', 39.948, 20.79, '#dc9039'],
  CO2: ['Carbon dioxide', 'CO₂', 44.0095, 37.13, '#965785'],
  H2: ['Hydrogen', 'H₂', 2.01588, 28.84, '#588f49'],
  He: ['Helium', 'He', 4.0026, 20.79, '#7768b2'],
  Ne: ['Neon', 'Ne', 20.1797, 20.79, '#c7525d'],
  CO: ['Carbon monoxide', 'CO', 28.0101, 29.14, '#807954'],
  CH4: ['Methane', 'CH₄', 16.0425, 35.69, '#527cb9'],
}
export const air = { N2: 78.08, O2: 20.95, Ar: 0.93, CO2: 0.04 }
export const allowed = (liquid, k) =>
  Object.hasOwn(gases, k) && (liquid !== 'methane' || !['CO2', 'CH4'].includes(k))
export function normalize(parts, liquid = 'water', mass = false) {
  if (!parts || typeof parts !== 'object' || Array.isArray(parts)) throw Error('Invalid gas mixture')
  let sum = 0
  const out = {}
  for (const [k, w] of Object.entries(parts)) {
    if (!allowed(liquid, k) || !Number.isFinite(w) || w < 0) throw Error('Invalid gas ratio for ' + k)
    if (w > 0) sum += out[k] = w / (mass ? gases[k][2] : 1)
  }
  if (!(sum > 0 && Number.isFinite(sum))) throw Error('Enter at least one positive ratio.')
  for (const k in out) out[k] /= sum
  return out
}
export function proportions(p) {
  const f = p.mix / 100
  if (p.blend) {
    const { gas, rest } = p.blend
    if (!allowed(p.liquid, gas) || !Number.isFinite(f) || f < 0 || f > 1) throw Error('Invalid sweep gas')
    const shares = normalize(rest, p.liquid)
    if (shares[gas]) throw Error('Repeated sweep gas')
    for (const k of Object.keys(shares)) shares[k] *= 1 - f
    shares[gas] = f
    return shares
  }
  if (p.carrier === 'hydrogen') return { H2: 1 - f, He: f }
  if (p.liquid === 'methane') return { N2: 1 - f, Ar: f }
  const shares = normalize(air)
  for (const k of Object.keys(shares)) shares[k] *= 1 - f
  shares.CO2 += f
  return shares
}
export function configure(p, parts, gas, byMass = false) {
  const rest = normalize(parts, p.liquid, byMass)
  const mix = (rest[gas] ?? 0) * 100
  delete rest[gas]
  if (!Object.keys(rest).length) rest[gas === 'N2' ? 'Ar' : 'N2'] = 1
  const out = { ...p, mix, blend: { gas, rest: normalize(rest, p.liquid) } }
  proportions(out)
  return out
}
export function carrier(p) {
  const fractions = proportions(p)
  let mass = 0,
    C = 0
  for (const [k, x] of Object.entries(fractions)) {
    mass += x * gases[k][2]
    C += x * gases[k][3]
  }
  return {
    mass,
    cp: (1000 * C) / mass,
    Rd: 8314.462618 / mass,
    epsilon: (p.liquid === 'methane' ? 16.0425 : 18.01528) / mass,
  }
}
export function planetFor(p) {
  return (
    p.planet ??
    (p.liquid === 'methane'
      ? { radiusKm: 2575, bond: 26, irradiance: 15 }
      : p.carrier === 'hydrogen'
        ? { radiusKm: 69911, bond: 50, irradiance: 50 }
        : { radiusKm: 6371, bond: 30, irradiance: 1361 })
  )
}
export function validatePlanet(planet) {
  for (const [key, min, max] of [
    ['radiusKm', 1, 1e6],
    ['bond', 0, 100],
    ['irradiance', 0, 1e6],
  ]) {
    if (!Number.isFinite(planet?.[key]) || planet[key] < min || planet[key] > max)
      throw Error('Invalid ' + key)
  }
}
