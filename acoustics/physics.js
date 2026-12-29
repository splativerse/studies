import { methaneSpeed, ammoniaSpeed, deepSpeed } from './liquids.js'

const liquidLoss = ['alpha', 'Assumed loss at 1 kHz', 'dB/km', 0, 1, 0.01, 0]
const gasLoss = ['alpha', 'Assumed loss at 1 kHz', 'dB/km', 0, 100, 1, 5]
const liquidSpeed = { methane: methaneSpeed, ammonia: ammoniaSpeed, deep: deepSpeed }

// Distances in metres, frequency in Hz, sound speed in m/s and absorption in dB/m.
export const media = {
  air: {
    name: 'Earth air',
    fields: [
      ['temperature', 'Temperature', '°C', -20, 50, 1, 20],
      ['humidity', 'Relative humidity', '%', 10, 100, 1, 60],
      ['pressure', 'Air pressure', 'kPa', 70, 110, 0.1, 101.3],
    ],
  },
  sea: {
    name: 'Seawater',
    fields: [
      ['temperature', 'Temperature', '°C', 2, 30, 1, 12],
      ['salinity', 'Salinity', '‰', 25, 40, 0.5, 35],
      ['depth', 'Depth', 'm', 0, 5000, 10, 10],
      ['ph', 'pH', '', 7.7, 8.3, 0.05, 8.1],
    ],
  },
  deep: {
    name: 'Seawater · high pressure',
    hint: 'Sea pressure is relative to one atmosphere. Set the assumed absorption separately.',
    fields: [
      ['temperature', 'Temperature', '°C', 0, 30, 1, 2],
      ['pressure', 'Sea pressure', 'MPa', 0, 100, 1, 80],
      ['salinity', 'Absolute salinity', 'g/kg', 25, 40, 0.5, 35],
      liquidLoss,
    ],
  },
  methane: {
    name: 'Liquid methane · CH₄',
    hint: 'Both source and receiver are immersed in pure methane. Titan’s seas can contain other liquids.',
    fields: [
      ['temperature', 'Temperature', '°C', -180, -164, 1, -179],
      ['pressure', 'Absolute pressure', 'MPa', 0.15, 5, 0.05, 0.15],
      liquidLoss,
    ],
  },
  ammonia: {
    name: 'Liquid ammonia · NH₃',
    hint: 'Both source and receiver are immersed in pure ammonia. Jupiter’s hail also contains water.',
    fields: [
      ['temperature', 'Temperature', '°C', -65, 20, 1, -40],
      ['pressure', 'Absolute pressure', 'MPa', 1, 20, 0.5, 1],
      liquidLoss,
    ],
  },
  mars: { name: 'Mars · CO₂', fields: [['temperature', 'Temperature', '°C', -100, 0, 1, -53]] },
  titan: {
    name: 'Titan · N₂ / CH₄',
    fields: [['temperature', 'Temperature', '°C', -185, -170, 1, -179], gasLoss],
  },
  jupiter: {
    name: 'Jupiter · H₂ / He',
    fields: [['temperature', 'Temperature', '°C', -100, -85, 1, -90], gasLoss],
  },
  gas: {
    name: 'Custom gas',
    fields: [
      ['temperature', 'Temperature', '°C', -200, 500, 1, -179],
      ['mass', 'Molar mass', 'g/mol', 2, 80, 0.1, 27.5],
      ['gamma', 'Heat capacity ratio', '', 1.1, 1.67, 0.01, 1.4],
      gasLoss,
    ],
  },
  rock: {
    name: 'Rock · P wave',
    fields: [
      ['modulus', 'P-wave modulus', 'GPa', 1, 200, 1, 86],
      ['density', 'Density', 'kg/m³', 800, 4000, 10, 2700],
      ['quality', 'Quality factor Q', '', 10, 1000, 10, 200],
    ],
  },
  vacuum: { name: 'Vacuum', fields: [] },
}
export function defaults(medium) {
  return { medium, ...Object.fromEntries(media[medium].fields.map(([key, , , , , , v]) => [key, v])) }
}
const db = 20 / Math.LN10
export function channel(p) {
  const t = p.temperature,
    T = t + 273.15,
    S = p.salinity,
    D = p.depth
  let speed, highSpeed, absorption
  switch (p.medium) {
    case 'air': {
      speed = Math.sqrt(1.4 * 287.05 * T)
      // ISO 9613-1. Water vapour molar concentration is in percent.
      const theta = T / 293.15,
        pr = p.pressure / 101.325
      const h = (p.humidity * 10 ** (-6.8346 * (273.16 / T) ** 1.261 + 4.6151)) / pr
      const fo = pr * (24 + (40400 * h * (0.02 + h)) / (0.391 + h))
      const fn = pr * theta ** -0.5 * (9 + 280 * h * Math.exp(-4.17 * (theta ** (-1 / 3) - 1)))
      absorption = (f) =>
        db *
        f *
        f *
        ((1.84e-11 * Math.sqrt(theta)) / pr +
          theta ** -2.5 *
            ((0.01275 * Math.exp(-2239.1 / T)) / (fo + (f * f) / fo) +
              (0.1068 * Math.exp(-3352 / T)) / (fn + (f * f) / fn)))
      break
    }
    case 'sea': {
      // Mackenzie (1981) uses metres. Ainslie & McColm use km and kHz.
      speed =
        1448.96 +
        4.591 * t -
        0.05304 * t * t +
        0.0002374 * t ** 3 +
        1.34 * (S - 35) +
        0.0163 * D +
        1.675e-7 * D ** 2 -
        0.01025 * t * (S - 35) -
        7.139e-13 * t * D ** 3
      const f1 = 0.78 * Math.sqrt(S / 35) * Math.exp(t / 26),
        f2 = 42 * Math.exp(t / 17),
        z = D / 1000
      absorption = (f) => {
        const k2 = (f / 1000) ** 2
        return (
          0.001 *
          k2 *
          ((0.106 * Math.exp((p.ph - 8) / 0.56) * f1) / (f1 * f1 + k2) +
            (((0.52 * (1 + t / 43) * S) / 35) * Math.exp(-z / 6) * f2) / (f2 * f2 + k2) +
            0.00049 * Math.exp(-t / 27 - z / 17))
        )
      }
      break
    }
    case 'mars': {
      // Two-band approximation. Measured pressure attenuation at three band centres.
      speed = 240 * Math.sqrt(T / 220)
      highSpeed = 250 * Math.sqrt(T / 220)
      absorption = (f) =>
        db *
        (f < 4500
          ? 0.21 * (f / 4500)
          : f < 8500
            ? 0.21 + (0.13 * (f - 4500)) / 4000
            : 0.34 + (0.09 * (f - 8500)) / 4500)
      break
    }
    case 'methane':
    case 'ammonia':
    case 'deep':
      speed = liquidSpeed[p.medium](p)
      break
    case 'titan':
    case 'jupiter':
    case 'gas': {
      const mass = p.medium === 'titan' ? 27.5 : p.medium === 'jupiter' ? 2.3 : p.mass
      const gamma = p.medium === 'gas' ? p.gamma : 1.4
      speed = Math.sqrt((gamma * 8314.462618 * T) / mass)
      break
    }
    case 'rock':
      speed = Math.sqrt((p.modulus * 1e9) / p.density)
      absorption = (f) => (db * Math.PI * f) / (p.quality * speed)
      break
    case 'vacuum':
      return null
    default:
      throw Error('Unknown medium')
  }
  // Reference gases and liquid fits predict speed only. Loss is a separate experiment.
  absorption ??= (f) => (p.alpha / 1000) * (f / 1000) ** 2
  return { speed, highSpeed, absorption, velocity: (f) => (highSpeed && f >= 240 ? highSpeed : speed) }
}
export function path(c, range, hz) {
  if (!c) return null
  const v = c.velocity(hz),
    spread = 20 * Math.log10(range),
    absorption = c.absorption(hz) * (range - 1)
  return { speed: v, time: range / v, wavelength: v / hz, spread, absorption, loss: spread + absorption }
}
