import {
  width,
  height,
  gridPoint,
  sampleGrid,
  sample,
  windStep,
  stride,
  seconds,
} from '../../atmos/src/flow.js'
import { clamp } from '../../atmos/src/volume.js'

export const masks = {
  dry: 'Dry land',
  mixed: 'Mixed coast',
  flat: 'Flat coast',
  warm: 'Warm liquid',
  cold: 'Cold liquid',
  ice: 'Frozen basin',
}
export const channels = [
  'wet',
  'ice',
  'heightKm',
  'evapKgM2',
  'supply',
  'fetch',
  'riseKm',
  'liquidK',
  'currentXMS',
  'currentYMS',
  'currentZMS',
]
const n = channels.length
// Keep the two masks independent of the wind history. A bounded upwind
// stencil estimates transport, never feeding yesterday's mask into tomorrow.
export function surface(
  field,
  mask,
  terrain,
  source,
  driving = null,
  currentPct = 0,
  season = null,
  deposits = null,
) {
  if (!Object.hasOwn(masks, mask)) throw Error('Unknown surface')
  const data = new Float32Array(width * height * n)
  for (let i = 0; i < width * height; i++) {
    const k = i * n
    if (mask !== 'flat') data[k + 2] = terrain.heightKm[i]
    if (mask === 'dry' || !terrain.wet[i]) continue
    const lat = Math.abs(gridPoint(i)[1])
    const water = source[mask] ?? source[lat > 0.84 ? 'ice' : lat > 0.48 ? 'cold' : 'warm']
    data[k] = 1
    data[k + 1] = water.ice + (1 - water.ice) * (deposits?.ice(i) ?? 0)
    data[k + 3] = water.evapKgM2
    data[k + 4] = water.supply
    data[k + 7] = water.tempK
  }
  const tmp = new Float64Array(n),
    wind = new Float64Array(stride)
  const dt = seconds / (field.settings.radiusKm * 1000)
  if (driving && currentPct && mask !== 'dry') {
    // Backtrace a day of slower currents against the unmodified reservoir.
    // Stop at coasts and ice. Never transport the land mask itself.
    const initial = data.slice()
    for (let i = 0; i < width * height; i++) {
      const k = i * n,
        o = i * stride
      if (!initial[k] || initial[k + 1] > 0.5) continue
      const [x, y, z] = gridPoint(i)
      const factor = 0.01 * currentPct * (1 - initial[k + 1])
      const u = driving[o] * factor,
        v = driving[o + 1] * factor,
        w = driving[o + 2] * factor
      // Limit transport to one meridional cell per day even at extreme gains.
      const scale = Math.min(1, 0.049 / (8 * dt * Math.hypot(u, v, w) || 1e-12))
      let travel = 0
      for (let j = 1; j <= 8; j++) {
        const t = j * dt * scale
        sampleGrid(initial, n, x - t * u, y - t * v, z - t * w, tmp)
        if (tmp[0] < 0.999 || tmp[1] > 0.5) break
        travel = (j * scale) / 8
        for (const channel of [3, 4, 7])
          data[k + channel] = 0.3 * initial[k + channel] + (0.7 * tmp[channel]) / tmp[0]
      }
      data[k + 8] = u * travel
      data[k + 9] = v * travel
      data[k + 10] = w * travel
    }
  }
  if (deposits) {
    for (let i = 0; i < width * height; i++) {
      const k = i * n
      if (data[k]) {
        // The supplied Hydros column already accounts for its original ice.
        const open = 1 - deposits.ice(i)
        data[k + 3] *= open
        data[k + 4] *= open
      } else if (mask !== 'dry') {
        data[k + 4] = 0.035 * deposits.snow(i) + 0.24 * clamp(deposits.melt(i) / 3)
      }
    }
  }
  if (field.settings.pressure)
    for (let i = 0; i < width * height; i++) {
      const [x, y, z] = gridPoint(i),
        o = i * stride,
        k = i * n
      const u = field.data[o] * dt,
        v = field.data[o + 1] * dt,
        w = field.data[o + 2] * dt
      const along = (t) => sampleGrid(data, n, x + t * u, y + t * v, z + t * w, tmp)
      const behind = along(-1)
      const up = behind[2]
      data[k + 6] = clamp(0.75 * (along(1)[2] - up), -2, 2)
      if (mask === 'dry') continue
      // Follow the turning wind inland over a bounded 48 h footprint. This
      // samples a frozen snapshot, never recursively resamples prior humidity.
      let a = x,
        b = y,
        c = z,
        total = 0,
        weight = 0,
        gain = 1,
        summit = data[k + 2]
      for (let j = 0; j <= 16; j++) {
        sampleGrid(data, n, a, b, c, tmp)
        // Rain out a fraction of each upstream contribution over the
        // intervening ridge. Nearby sources on this side still replenish it.
        summit = Math.max(summit, tmp[2])
        const barrier = summit - Math.max(data[k + 2], tmp[2])
        total += gain * tmp[4] * (season && barrier > 0 ? Math.exp(-0.48 * barrier) : 1)
        weight += gain
        gain *= 0.93
        sampleGrid(field.data, stride, a, b, c, wind)
        a -= dt * wind[0]
        b -= dt * wind[1]
        c -= dt * wind[2]
        const r = Math.hypot(a, b, c)
        a /= r
        b /= r
        c /= r
      }
      data[k + 5] = total / weight
    }
  function sample(x, y, z, w) {
    const a = sampleGrid(data, n, x, y, z, tmp)
    for (let j = 0; j < n; j++) w[channels[j]] = a[j]
    // Interpolate temperature over liquid area only.
    if (w.wet) w.liquidK /= w.wet
    deposits?.sample(x, y, z, w)
    return w
  }
  function adjust(x, y, z, w) {
    sample(x, y, z, w)
    const lee = Math.max(0, -w.riseKm)
    if (season) {
      const snow = w.snowCover ?? 0,
        ice = w.seaIceCover ?? 0
      const offset = season.heat(y) - 4 * snow - 2 * ice
      w.surfaceDelta = w.temp + offset - 4.6 * w.heightKm + season.phaseOffset
      w.temp = clamp(w.temp + offset, -5, 38)
      w.rh += field.settings.humidity * 0.08 * snow
      w.lift *= 1 - 0.23 * snow - 0.13 * ice
    }
    w.rh = clamp(0.84 * w.rh + field.settings.humidity * 0.46 * w.fetch - 10 * lee, 0, 100)
    // Sensible heating helps a warm land parcel rise. Moisture is still
    // required, so this cannot turn a dry atmosphere into a cloud source.
    const thermal = 0.68 * (1 - w.wet) * clamp((w.temp - 5) / 22) * clamp(1 - w.shear / 9)
    w.lift = clamp(w.lift + field.settings.lift * (0.88 * w.riseKm + 0.34 * w.fetch + thermal), 0, 4)
    const warming = 4 * (w.fetch - 0.35 * w.wet) - 3 * w.heightKm + 2 * lee
    w.temp = clamp(w.temp + warming, -5, 38)
    w.lapse = clamp(w.lapse + 0.11 * warming, 3, 9.5)
    w.cap = clamp(w.cap + 0.18 * warming, 1, 11)
  }
  return { data, sample, adjust, mask }
}

export const upperChannels = ['vxMS', 'vyMS', 'vzMS', 'lofted', 'veil']
// Diagnostic upper layer. Backtrace three hours of faster or retrograde wind
// from every node. Sample rising lower air along that path and spread it into
// the outflow. There is no persistent particle history to replay on seek.
export function outflow(field, at, upperMS, coupling) {
  const m = upperChannels.length,
    data = new Float32Array(width * height * m)
  const a = new Float64Array(m),
    w = {}
  for (let i = 0; i < width * height; i++) {
    const [x, y, z] = gridPoint(i),
      k = i * m,
      o = i * stride
    at(x, y, z, w)
    data[k] = field.data[o] - z * upperMS
    data[k + 1] = field.data[o + 1]
    data[k + 2] = field.data[o + 2] + x * upperMS
    data[k + 3] = (coupling * w.cover * (0.24 + 0.76 * w.tower) * w.rh) / 100
  }
  const dt = seconds / (field.settings.radiusKm * 1000)
  for (let i = 0; i < width * height; i++) {
    const [x, y, z] = gridPoint(i),
      k = i * m
    let veil = 0
    for (let j = 1; j <= 4; j++) {
      const t = (j * dt) / 4
      sampleGrid(data, m, x - data[k] * t, y - data[k + 1] * t, z - data[k + 2] * t, a)
      veil += a[3] * 0.25
    }
    data[k + 4] = veil
  }
  return {
    data,
    sample(x, y, z) {
      return sampleGrid(data, m, x, y, z, a)[4]
    },
  }
}

// Trace a parcel on the sphere. Cartesian steps cross the date line and
// poles without a special polar velocity convention.
export function trail(field, start, layer = 'wind') {
  const high = layer === 'upper',
    liquid = layer === 'current'
  const grid = liquid ? field.boundary.data : high ? field.upper.data : field.data
  const m = liquid ? n : high ? upperChannels.length : stride
  const dt = ((liquid ? 8 : 0.2) * seconds) / (field.settings.radiusKm * 1000)
  const v = new Float64Array(m),
    path = [start]
  let [x, y, z] = start
  for (let i = 0; i < 12; i++) {
    if (layer === 'wind') {
      sample(field, x, y, z, v)
      windStep(field, x, y, z, dt, v)
      x = v[0]
      y = v[1]
      z = v[2]
      path.push([x, y, z])
      continue
    }
    sampleGrid(grid, m, x, y, z, v)
    if (liquid) {
      if (v[0] < 0.999 || v[1] > 0.5) break
      v[0] = v[8]
      v[1] = v[9]
      v[2] = v[10]
    }
    const dot = x * v[0] + y * v[1] + z * v[2]
    x += dt * (v[0] - dot * x)
    y += dt * (v[1] - dot * y)
    z += dt * (v[2] - dot * z)
    const r = Math.hypot(x, y, z)
    x /= r
    y /= r
    z /= r
    path.push([x, y, z])
  }
  return path
}

// Project upper minus lower velocity into the Atmos tangent plane. Atmos
// uses X east, Z south. Wind common to both layers translates the whole
// cell and must not affect the relative tilt of its crown.
export function shapeCloud(field, site, coupling) {
  const [x, y, z] = site.xyz
  if (!field.settings.pressure) field.boundary.sample(x, y, z, site.local)
  site.veil = field.upper?.sample(x, y, z) ?? 0
  if (!field.upper || !coupling || !site.recipe) return
  const a = sampleGrid(field.data, stride, x, y, z, new Float64Array(stride))
  const b = sampleGrid(
    field.upper.data,
    upperChannels.length,
    x,
    y,
    z,
    new Float64Array(upperChannels.length),
  )
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    dz = b[2] - a[2],
    r = Math.hypot(x, z)
  const east = r ? (x * dz - z * dx) / r : dz
  const south = r ? (y * (x * dx + z * dz)) / r - r * dy : y * dx
  const depth = site.topM - site.baseM
  const mix = clamp(0.55 * b[3] + 0.45 * site.veil)
  // Limit differential displacement on shallow clouds. Broadening also
  // dilutes extinction so spreading alone cannot create condensate.
  const seconds = 100 * coupling * clamp(depth / 4000) * (0.3 + 0.7 * mix)
  site.recipe.params.outflow = {
    eastM: east * seconds,
    southM: south * seconds,
    spread: mix * (0.4 + 0.6 * site.local.tower),
  }
}
