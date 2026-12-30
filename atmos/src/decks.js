// Local experiments. Pressure bounds (bar) restrict the modeled condensate,
// not the extent of the planet's atmosphere. Heights are above launch.
export const decks = {
  jovian: {
    name: 'Jupiter · water',
    band: [2, 12],
    km: 64,
    params: {
      gravity: 24.8,
      pressure: 8000,
      temp: 25,
      rh: 88,
      lapse: 2.05,
      lift: 24,
      cap: 30,
      width: 16,
      mix: 14,
      flux: 20,
      exposure: 5,
      planet: { radiusKm: 69911, bond: 50, irradiance: 50 },
    },
  },
  saturn: {
    name: 'Saturn · water',
    band: [4, 30],
    km: 128,
    params: {
      gravity: 10.4,
      pressure: 18000,
      temp: 31,
      rh: 87,
      lapse: 0.95,
      lift: 65,
      cap: 84,
      width: 35,
      mix: 10,
      flux: 9,
      exposure: 6,
      planet: { radiusKm: 58232, bond: 34, irradiance: 15 },
    },
  },
  uranus: {
    name: 'Uranus · methane ice',
    band: [0.35, 2.5],
    km: 64,
    params: {
      liquid: 'methane',
      gravity: 8.7,
      pressure: 1600,
      temp: 84,
      rh: 86,
      lapse: 0.7,
      lift: 19,
      cap: 24,
      width: 12,
      mix: 15,
      flux: 2,
      exposure: 8,
      planet: { radiusKm: 25362, bond: 30, irradiance: 3.7 },
    },
  },
  neptune: {
    name: 'Neptune · methane ice',
    band: [0.12, 2.5],
    km: 64,
    params: {
      liquid: 'methane',
      gravity: 11.2,
      pressure: 1700,
      temp: 85,
      rh: 91,
      lapse: 0.85,
      lift: 34,
      cap: 39,
      width: 16,
      mix: 18,
      flux: 1.4,
      exposure: 8,
      planet: { radiusKm: 24622, bond: 29, irradiance: 1.5 },
    },
  },
  superearth: {
    name: 'Super-Earth · H₂ envelope',
    band: [0.5, 60],
    km: 128,
    params: {
      gravity: 16,
      pressure: 25000,
      temp: 32,
      rh: 78,
      lapse: 1.25,
      lift: 44,
      cap: 60,
      width: 22,
      mix: 12,
      flux: 160,
      exposure: 2,
      planet: { radiusKm: 11000, bond: 28, irradiance: 1060 },
    },
  },
}
export const retentions = [0.01, 0.03, 0.05, 0.1, 0.3, 1, 3, 10, 24]
export const retained = (p) => (p.deck ? (p.retainedPercent ?? (frozen(p) ? 0.05 : 0.3)) : 24)
export const windows = [16, 32, 64, 128, 256]
export const heightKm = (p) => p.windowKm ?? decks[p.deck]?.km ?? 16
export const soundingStep = (p) => heightKm(p) / 160
export const lidMax = (p) => (p.deck ? heightKm(p) : 14)
export const frozen = (p) => p.liquid === 'methane' && p.carrier === 'hydrogen'
export const species = (p) =>
  frozen(p) ? 'Methane ice' : p.liquid === 'methane' ? 'Liquid methane' : 'Liquid water'
export function deckParams(deck) {
  const p = {
    deck,
    source: 'pressure',
    carrier: 'hydrogen',
    liquid: 'water',
    solar: 0,
    heat: 0,
    shear: 0.25,
    ...decks[deck].params,
  }
  return { ...p, windowKm: heightKm(p), retainedPercent: retained(p) }
}
export function layerInfo(p) {
  if (!p.deck) return
  return {
    name: decks[p.deck].name,
    condensate: species(p),
    bandBar: decks[p.deck].band,
    windowKm: heightKm(p),
    retainedPercent: retained(p),
  }
}
export function pressureText(hpa) {
  return hpa >= 1000 ? Number((hpa / 1000).toPrecision(4)) + ' bar' : Number(hpa.toPrecision(4)) + ' hPa'
}
