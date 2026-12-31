// The field decides which fixed sites reach saturation. Only selected sites
// pay for a full Atmos parcel, and only the inspector needs a 3D volume.
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js'
import { defaults } from './model.js'
import { column } from './parcel.js'
import { clamp, stream } from './volume.js'
import { sample, stride, seconds } from './flow.js'

export const siteCount = 512
export function direction(id) {
  if (!Number.isInteger(id) || id < 0 || id >= siteCount) throw Error('Invalid site')
  const y = 1 - (2 * (id + 0.5)) / siteCount,
    r = Math.sqrt(1 - y * y),
    a = id * 2.399963229728653
  return [r * Math.cos(a), y, r * Math.sin(a)]
}

export function weather(field) {
  const { seed, pressure, humidity, lift } = field.settings
  const noise = new SimplexNoise({ random: stream(seed ^ 0x9ec1) })
  const v = new Float64Array(stride)
  const phase = field.tick * (field.settings.drift ?? 1) * 0.012,
    c = Math.cos(phase),
    s = Math.sin(phase)
  // Resupply detail in 3D, along the locally displaced air mass, with
  // progressively shorter wavelengths. It modulates saturation and ascent.
  function at(x, y, z, w = {}) {
    if (!pressure) {
      for (const key of [
        'rh',
        'temp',
        'lift',
        'shear',
        'convergence',
        'front',
        'wind',
        'bearing',
        'lapse',
        'cap',
        'width',
        'detail',
        'cover',
        'tower',
      ])
        w[key] = 0
      return w
    }
    sample(field, x, y, z, v)
    const [vx, vy, vz, temp, rh, convergence, ascent, shear, front] = v
    const d = (seconds / ((field.settings.radiusKm ?? 6371) * 1000)) * (1.55 + 0.14 * shear)
    const u = x - d * vx,
      b = y - d * vy + 0.022 * front + 0.007 * temp,
      a = z - d * vz
    const q = c * u + s * a,
      r = c * a - s * u
    const turbulence = noise.noise3d(q * 10, b * 10, r * 10)
    const t = 21,
      m = t * b + 0.96 * turbulence
    const detail =
      0.51 * turbulence +
      0.43 * noise.noise3d(t * q, m, t * r) +
      0.33 * noise.noise3d(t * q * 2.7, m * 2.7, t * r * 2.7) +
      0.21 * noise.noise3d(t * q * 6, m * 6, t * r * 6)
    w.rh = clamp(rh + 0.255 * humidity * detail, 0, 100)
    w.temp = temp
    w.lift = clamp(ascent + lift * detail * 0.83, 0, 4)
    w.shear = shear
    w.convergence = convergence
    w.front = front
    w.wind = Math.hypot(vx, vy, vz)
    w.bearing =
      ((Math.atan2(y * (x * vx + z * vz) - (1 - y * y) * vy, x * vz - z * vx) * 180) / Math.PI + 360) % 360
    // Shear limits vertical organization, while warm, weakly sheared
    // rising columns can grow above the mechanically forced layer.
    w.lapse = clamp(5.7 + 0.108 * temp + 0.57 * detail - 0.4 * shear - 0.64 * front, 3, 9.5)
    w.cap = clamp(3.2 + 0.18 * temp - 0.5 * shear + detail, 1, 11)
    w.width = clamp(3 + shear * 0.79 + front * 2, 1, 10)
    w.detail = detail
    if (field.boundary) {
      field.boundary.adjust(x, y, z, w)
      if (field.boundary.overview) return field.boundary.overview(w)
    }
    // Cheap dew-point depression proxy for the overview only.
    const aT = (17.67 * w.temp) / (243.5 + w.temp) + Math.log(Math.max(1, w.rh) / 100)
    const base = 0.125 * Math.max(0, w.temp - (243.5 * aT) / (17.67 - aT))
    w.cover = pressure && w.rh >= 35 ? clamp((w.lift - base) * 1.6) : 0
    w.tower = clamp((w.lapse - 6.4) * 0.66) * clamp(w.cap / 4)
    return w
  }
  function parcelAt(id, xyz) {
    if (!Number.isInteger(id) || id < 0 || id > 0xffffffff) throw Error('Expected a uint32 cloud ID')
    if (xyz.length !== 3 || !xyz.every(Number.isFinite) || Math.abs(Math.hypot(...xyz) - 1) > 1e-6)
      throw Error('Expected a unit direction')
    const local = at(...xyz)
    const cellSeed = (seed + Math.imul(id + 1, 0x78b5299d)) >>> 0
    const result = { id, seed: cellSeed, xyz, kind: 'Clear air', baseM: null, topM: null, tau: 0, local }
    if (!pressure || local.rh < (field.boundary?.minRH ?? 35)) return result
    const { rh, temp, lift, shear, bearing, lapse, cap, width } = local
    const params = field.boundary?.params?.(local) ?? {
      ...defaults,
      rh,
      temp,
      lift,
      shear,
      bearing,
      lapse,
      cap,
      width,
      pressure,
    }
    const parcel = column(params)
    if (parcel.depth > 0) {
      result.kind = parcel.kind
      result.baseM = parcel.base
      result.topM = parcel.top
      result.tau = parcel.tau
      result.recipe = { tool: 'Atmos', version: 1, seed: cellSeed, params, block: 0, resolution: 96 }
    }
    return result
  }
  const site = (id) => parcelAt(id, direction(id))
  return { at, parcelAt, site, sites: () => Array.from({ length: siteCount }, (_, i) => site(i)) }
}
