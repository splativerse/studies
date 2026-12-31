// Regional estimates for the two condensables with solid/liquid boundaries.
// A year is in 24-hour days. The weather clock always advances in three hours.
import { createFlow, gridPoint, width, height, sampleGrid, seconds } from '../../atmos/src/flow.js'
import { titan } from '../../atmos/src/model.js'
import { weather } from '../../atmos/src/weather.js'
import { noiseField, clamp, mix } from '../../atlas/paint.js'
import { surface } from './ventus.js'

export const depositDefaults = {
  deposits: 'off',
  depositSeed: 91,
  axialTilt: 23,
  yearDays: 360,
  insolation: 100,
}
export const depositModes = { off: 'Prescribed only', right: 'Estimate on B', both: 'Estimate on both' }
export const depositChannels = [
  'snowKgM2',
  'persistentSnowKgM2',
  'snowCover',
  'seaIceCover',
  'meltKgM2Day',
  'persistentSnowCover',
  'persistentSeaIceCover',
]
export const precipitationChannels = ['rainKgM2Day', 'snowKgM2Day']
const n = depositChannels.length,
  cells = width * height,
  seasons = 8
const period = (p) => p.yearDays * (86400 / seconds)
export function validateDeposits(p) {
  if (!Object.hasOwn(depositModes, p.deposits)) throw Error('Unknown surface deposit mode')
  for (const [key, min, max] of [
    ['depositSeed', 0, 0xffffffff],
    ['axialTilt', 0, 90],
    ['yearDays', 40, 2000],
    ['insolation', 60, 140],
  ])
    if (!Number.isInteger(p[key]) || p[key] < min || p[key] > max) throw Error('Invalid ' + key)
}

// Thermal departures in the common lower-air coordinate. Methane uses
// 0.18 K per degree of this proxy, just like the Planet Lab parcel adapter.
export function seasonAt(p, tick) {
  const day = (tick % period(p)) * (seconds / 86400)
  const year = day / p.yearDays
  const amplitude = 25 * Math.sin((p.axialTilt * Math.PI) / 180) * Math.sin(2 * Math.PI * year)
  return {
    year,
    day,
    phaseOffset: p.medium === 'methane' ? (titan.temp - 90.69) / 0.18 - 21 : 0,
    heat: (y) => 0.45 * (p.insolation - 100) + y * (amplitude - 8 * y),
  }
}

// Light-weight delivery proxy, in kg m^-2 per 24 hours. The full Atmos
// fallout model requires a resolved 3D cell and remains a separate product.
function delivery(w) {
  return 8 * w.cover * clamp((w.rh - 40) / 55) * clamp(w.lift / 2.5) * (0.45 + 0.55 * w.tower)
}
export function precipitation(w, medium, out = {}) {
  const methane = medium === 'methane'
  const t = w.surfaceDelta ?? (methane ? (w.temp - 90.69) / 0.18 : w.temp)
  const rate = delivery(w)
  out.snow = rate * clamp(0.5 - t / 4)
  out.rain = rate - out.snow
  return out
}

export function precipitationGrid(field) {
  const data = new Float32Array(cells * 2),
    w = {},
    r = {}
  const { at } = weather(field)
  for (let i = 0; i < cells; i++) {
    precipitation(at(...gridPoint(i), w), field.medium, r)
    data[2 * i] = r.rain
    data[2 * i + 1] = r.snow
  }
  return data
}

// Longitude samples crowd together towards the poles. Average delivery
// across roughly one meridional cell before applying the freezing threshold.
// Keep dry ground separate from water and wrap the neighbourhood at 0°.
function regionalFall(fall, wet) {
  const result = fall.slice()
  for (let row = 1; row < height - 1; row++) {
    const start = row * width
    const radius = Math.floor(0.5 / Math.sin((row * Math.PI) / (height - 1)))
    if (!radius) continue
    for (let col = 0; col < width; col++) {
      if (wet?.[start + col]) continue
      let total = 0,
        count = 0
      for (let j = -radius; j <= radius; j++) {
        const i = start + ((col + j + width) % width)
        if (wet?.[i]) continue
        total += fall[i]
        count++
      }
      result[start + col] = total / count
    }
  }
  return result
}

// Prime a seasonal store from a fixed set of analytic weather samples.
// The previous year's snow affects reflected heat, melt and next snowfall.
// No per-frame snow history, global clock or mutable particle stream.
export function depositCycle(p, settings, terrain, source, mask, adapt) {
  const flow = createFlow(settings)
  const cold = p.medium === 'methane'
  const noise = noiseField(p.depositSeed)
  const retention = new Float32Array(cells)
  const heights = terrain.heightKm
  for (let i = 0; i < cells; i++) {
    const [x, y, z] = gridPoint(i)
    // North-facing slopes in the north (and the reverse in the south)
    // receive less direct light. The pole itself has no preferred azimuth.
    const slope =
      mask === 'flat' || i < width || i >= cells - width ? 0 : y * (heights[i - width] - heights[i + width])
    retention[i] =
      0.6 * noise(x * 10, y * 10, z * 10) + 0.4 * noise(x * 26, y * 26, z * 26) + 0.2 * Math.tanh(slope)
  }
  const samples = Array.from({ length: seasons }, (_, s) => {
    const tick = Math.round((period(p) * s) / seasons)
    const raw = flow('analytic', tick)
    const season = seasonAt(p, tick)
    const ground = surface(raw, mask, terrain, source, null, 0, season)
    const { at } = weather({ ...raw, boundary: adapt(ground) })
    const heat = new Float32Array(cells),
      fall = new Float32Array(cells),
      w = {}
    for (let i = 0; i < cells; i++) {
      const xyz = gridPoint(i)
      at(...xyz, w)
      if (w.wet > 0.5) {
        heat[i] = 0.32 * (w.liquidK - 273.15) + 0.68 * w.surfaceDelta - 2.5 * retention[i]
      } else {
        // Windward lift supplies condensate. Sheltered slopes retain more
        // of the wind-blown snow. Variation cannot create a new source.
        const drift = 1 - 0.36 * Math.tanh(w.riseKm * 2) + 0.32 * retention[i]
        heat[i] = w.surfaceDelta - 3 * retention[i]
        fall[i] = delivery(w) * Math.max(0, drift)
      }
    }
    return { heat, fall: regionalFall(fall, mask === 'dry' ? null : terrain.wet) }
  })
  const snapshots = Array.from({ length: seasons }, () => new Float32Array(cells * n))
  const days = p.yearDays / seasons
  for (let i = 0; i < cells; i++) {
    const sea = mask !== 'dry' && terrain.wet[i]
    // The Hydros methane experiment has sinking solids.
    if (sea && cold) continue
    let mass = 0,
      minimum = Infinity
    for (let j = 1; j <= 4 * seasons; j++) {
      const s = j % seasons,
        { heat, fall } = samples[s]
      const t = heat[i] - (sea ? 2 : 4) * clamp(mass / 80)
      const gain = sea ? 1.4 * Math.max(0, -t) : fall[i] * clamp(0.5 - t / 4)
      const available = mass + days * gain
      const melt = Math.min(available, days * 1.7 * Math.max(0, t))
      mass = Math.min(2400, Math.max(0, available - melt - days * (sea ? 0 : 0.04)))
      if (j <= 3 * seasons) continue
      const data = snapshots[s],
        k = i * n
      if (sea) data[k + 3] = clamp(mass / 200)
      else {
        data[k] = mass
        data[k + 2] = 1 - Math.exp(-mass / 45)
        data[k + 4] = melt / days
      }
      minimum = Math.min(minimum, mass)
    }
    for (const data of snapshots) {
      if (sea) data[i * n + 6] = clamp(minimum / 200)
      else {
        data[i * n + 1] = minimum
        data[i * n + 5] = 1 - Math.exp(-minimum / 45)
      }
    }
  }
  return (year) => {
    const u = year * seasons,
      s = Math.floor(u)
    const a = snapshots[s],
      b = snapshots[(s + 1) % seasons]
    const data = new Float32Array(a.length)
    for (let i = 0; i < a.length; i++) data[i] = mix(a[i], b[i], u - s)
    const tmp = new Float64Array(n)
    return {
      data,
      snow: (i) => data[i * n + 2],
      ice: (i) => data[i * n + 3],
      melt: (i) => data[i * n + 4],
      sample(x, y, z, w) {
        sampleGrid(data, n, x, y, z, tmp)
        for (let j = 0; j < n; j++) w[depositChannels[j]] = tmp[j]
      },
    }
  }
}
