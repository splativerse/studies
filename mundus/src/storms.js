import { seconds, stormTracks, gridPoint, width, height } from '../../atmos/src/flow.js'
import { bulk } from '../../atmos/src/bulk.js'
import { clamp, noiseField, mix } from '../../atlas/paint.js'

export const stormDefaults = { cyclone: 0, arms: 0, dropPct: 7.5, eyePct: 0.6, wallPct: 0.55 }
export const pressureChannels = [
  'anomalyHpa',
  'gradientXHpaPer100Km',
  'gradientYHpaPer100Km',
  'gradientZHpaPer100Km',
]
const B = 1.5
const smooth = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t))
const length = (x, y, z) => Math.sqrt(x * x + y * y + z * z)

// A prescribed Holland radial profile, with pressure in hPa and radius in km.
// The gradient-balance speed is relative to the system, not a surface gust.
export function profile(event, km, out = {}) {
  const { dropHpa, windRadiusKm, f, density, b } = event
  const t = km > 0 ? Math.min(100, (windRadiusKm / km) ** b) : 100
  const exp = km > 0 ? Math.exp(-t) : 0
  const power = b * dropHpa * t * exp
  const rotation = km * 500 * f
  out.windMS = Math.sqrt((power * 100) / density + rotation * rotation) - rotation
  out.anomalyHpa = dropHpa * (exp - 1)
  out.gradient = km > 0 ? (100 * power) / km : 0
  return out
}

export function storms(field, reference, p) {
  const { radiusKm, seed } = field.settings
  const events = stormTracks(field.settings, field.tick)
  const { cyclone, eyePct, wallPct, dropPct, arms } = { ...stormDefaults, ...p }
  const { density } = bulk(reference)
  const baseline = reference.pressure
  const target = events.find((e) => e.slot === 'V' + cyclone && e.kind === 'low')
  for (const e of events) {
    e.anomalyHpa = (e.kind === 'low' ? -1 : 1) * 0.018 * baseline * e.strength
  }
  let active
  if (target && dropPct && field.settings.humidity && field.settings.lift) {
    // A pressure deck needs no free liquid surface. A solid world needs
    // exposed liquid with a source of the selected condensable.
    const w = field.boundary.sample?.(...target.xyz, {})
    const fuel = w ? (w.wet >= 0.5 && w.ice < w.wet * 0.5 ? clamp(w.supply / w.wet / 0.7) : 0) : 1
    if (fuel > 0) {
      active = Object.assign(target, {
        dropHpa: dropPct * 0.01 * baseline * fuel,
        eyeKm: (radiusKm * eyePct) / 100,
        windRadiusKm: (radiusKm * wallPct) / 100,
        density,
        f: (4 * Math.PI * Math.abs(target.xyz[1])) / (3600 * p.dayHours),
        b: B,
      })
      const omega = profile(active, active.windRadiusKm).windMS / (1000 * active.windRadiusKm)
      active.angularSpeedRadS = omega
      // Artistic prior. Blend integer modes so modest wind changes do not
      // switch every rainband at once. The pattern rotates slower than air.
      active.arms = arms || 1 + 4 * (1 - Math.exp(-omega * 550))
      // Use full supply for phase so crossing a coast cannot reset it.
      const full = profile({ ...active, dropHpa: dropPct * 0.01 * baseline }, active.windRadiusKm)
      const rate = full.windMS / (1000 * active.windRadiusKm)
      active.patternRadS = Math.min(0.016 * rate, Math.PI / (7 * seconds))
    }
  }
  const temp = {}
  function at(x, y, z, out = {}) {
    let a = 0,
      gx = 0,
      gy = 0,
      gz = 0
    for (const e of events) {
      const [i, j, k] = e.xyz
      const dot = x * i + y * j + z * k
      const east = i * z - k * x
      const offset = e.persistent ? e.stretch * east : 0
      const w = 1 - (2 * (1 - dot) - offset * east) / (e.scale * e.scale)
      let gain = 0
      if (w > 0) {
        a += e.anomalyHpa * w ** 3
        gain = (e.anomalyHpa * 6 * w * w) / (e.scale * e.scale)
      }
      if (e === active) {
        const s = length(i - x * dot, j - y * dot, k - z * dot)
        profile(e, radiusKm * Math.atan2(s, dot), temp)
        a += temp.anomalyHpa
        if (s > 1e-10) gain -= (temp.gradient * radiusKm) / (100 * s)
      }
      if (!gain) continue
      gain *= 100 / radiusKm
      const radial = dot + offset * east
      gx += gain * (i - offset * k - x * radial)
      gy += gain * (j - y * radial)
      gz += gain * (k + offset * i - z * radial)
    }
    out.anomalyHpa = a
    out.gx = gx
    out.gy = gy
    out.gz = gz
    out.gradient = length(gx, gy, gz)
    return out
  }
  let data
  return {
    events,
    active,
    baseline,
    at,
    get data() {
      if (data) return data
      data = new Float32Array(width * height * 4)
      const w = {}
      for (let i = 0; i < width * height; i++) {
        at(...gridPoint(i), w)
        data.set([w.anomalyHpa, w.gx, w.gy, w.gz], i * 4)
      }
      return data
    },
    adjust: active && circulation(active, field, reference, noiseField(seed)),
  }
}

// Subgrid detail shared by the close-up and arbitrary Atmos parcel queries.
// The resolved lower wind and ocean transport grids remain the background.
function circulation(e, field, reference, noise) {
  const [i, j, k] = e.xyz,
    r = Math.hypot(i, k)
  const sense = Math.sign(j),
    wall = e.windRadiusKm,
    eye = e.eyeKm * 0.5
  const radius = field.settings.radiusKm,
    limit = Math.cos((11 * wall) / radius)
  const scale = reference.lift / 1.75
  const phase = (field.tick * seconds * e.patternRadS) % (2 * Math.PI)
  const arms = Math.floor(e.arms)
  const sample = {}
  return (x, y, z, w) => {
    const d = x * i + y * j + z * k
    if (d < limit) {
      if (w.stormId === e.id) delete w.stormId
      return
    }
    const east = (i * z - k * x) / r,
      north = (y - j * d) / r
    const km = radius * Math.atan2(Math.hypot(east, north), d)
    const t = km / wall,
      theta = Math.atan2(north, east)
    const a = theta - sense * phase
    const nx = t * Math.cos(a),
      ny = t * Math.sin(a)
    const grain = noise(nx * 3, ny * 3, 0) + 0.45 * noise(nx * 10, ny * 10, 2)
    const twist = sense * 8 * Math.log1p(t) + 1.3 * noise(nx, ny, 1) + 0.65 * noise(nx * 0.4, ny * 0.4, 3)
    const bands = mix(Math.cos(arms * a + twist), Math.cos((arms + 1) * a + twist), e.arms - arms)
    const edge = smooth((km - eye) / Math.min(eye, 0.35 * wall) + 0.5)
    const ring = Math.exp(-(((t - 1) / 0.52) ** 2))
    const strength = smooth((11 - t) / 5) * clamp(e.dropHpa / reference.pressure / 0.04)
    const plume = edge * clamp(0.45 + 0.42 * bands + 0.24 * grain + 0.8 * ring - 0.035 * t)
    profile(e, km, sample)
    const dir = theta + (sense * Math.PI) / 2
    const u = sample.windMS * Math.cos(dir),
      v = sample.windMS * Math.sin(dir)
    const ang = (w.bearing * Math.PI) / 180
    const ex = mix(w.wind * Math.cos(ang), u, strength)
    const sy = mix(w.wind * Math.sin(ang), -v, strength)
    w.wind = Math.hypot(ex, sy)
    w.bearing = ((Math.atan2(sy, ex) * 180) / Math.PI + 360) % 360
    w.rh = mix(w.rh, 45 + edge * 25 + plume * 29, strength)
    w.lift = mix(
      w.lift,
      Math.min(reference.windowKm ? reference.windowKm * 0.75 : 4, scale * plume * (1.8 + 2.2 * ring)),
      strength,
    )
    w.cover = mix(w.cover, clamp(plume * 1.22 + grain * 0.14 * edge), strength)
    w.tower = mix(w.tower, plume * ring, strength)
    w.stormId = e.id
  }
}
