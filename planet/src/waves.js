// Regional wave energy. Eight incoming directions, one representative swell
// wavelength and a fixed 48-hour history. No previous wave frame is required.
import { gridPoint, width, height, stride, seconds, sampleGrid } from '../../atmos/src/flow.js'
import { climate, environment } from '../../hydros/src/climate.js'
import { preset, liquidProps, derive, clamp, tau } from '../../hydros/src/model.js'
import { groupSpeed } from '../../hydros/src/transport.js'
import { liquidBoundary } from './inputs.js'
import { channels as surface } from './ventus.js'

export const waveChannels = [
  'windSeaJm2',
  'swellJm2',
  'fluxXWm',
  'fluxYWm',
  'fluxZWm',
  'fetchM',
  'depthM',
  'windMS',
]
const n = waveChannels.length,
  count = width * height
const paths = 8,
  lags = 8,
  interval = 2,
  dt = interval * seconds
export const waveDefaults = { waveDepth: 60, surfaceWind: 30, shelter: 0, swellPct: 100, shelf: 0 }

// Sample the same lower wind as the clouds. Keep a small independent cache
// so inspecting old frames cannot change the atmospheric integration cursor.
export function history(flow, mode) {
  const cache = new Map()
  return (tick) => {
    const start = Math.floor(tick / interval) * interval
    const first = Math.max(0, start - interval * lags)
    for (const t of cache.keys()) if (t < first || t > start) cache.delete(t)
    for (let t = first; t <= start; t += interval) if (!cache.has(t)) cache.set(t, flow(mode, t).data)
    return Array.from({ length: lags }, (_, i) => {
      const t = start - (i + 1) * interval
      if (t < 0) return null
      const a = cache.get(t),
        b = cache.get(t + interval),
        f = (tick - start) / interval
      if (!f) return a
      const out = new Float32Array(a.length)
      for (let j = 0; j < out.length; j += stride)
        for (let k = j; k < j + 3; k++) out[k] = a[k] + f * (b[k] - a[k])
      return out
    })
  }
}

function basis(x, y, z) {
  const r = Math.hypot(x, z),
    c = r ? x / r : 1,
    s = r ? z / r : 0
  return { east: [-s, 0, c], south: [y * c, -r, y * s] }
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const heading = (v, { east, south }) => ((Math.atan2(dot(v, south), dot(v, east)) * 360) / tau + 360) % 360

export function waveField(field, past, controls) {
  const { waveDepth, surfaceWind, shelter, swellPct, shelf } = { ...waveDefaults, ...controls }
  const fluid = field.medium,
    cold = fluid === 'methane'
  const base = {
    ...preset('Wind fetch'),
    ...liquidProps(fluid),
    ...climate(fluid),
    hours: 0,
    ...liquidBoundary(fluid, field.reference),
    depth: waveDepth,
    shelf,
    span: 250,
    size: cold ? 16 : 48,
  }
  const { air, freeze } = environment(base)
  const { wave, k, period } = derive(base)
  const speed = groupSpeed(base, k),
    stiffness = base.rho * base.gravity
  const radius = field.settings.radiusKm * 1000
  const scale = surfaceWind / 100,
    seaScale = scale * (1 - shelter / 100)
  const data = new Float32Array(count * n),
    ground = field.boundary.data
  const drag = 0.0013 * air
  const decay = Math.exp(-dt * (1 / (36 * 3600) + ((4 * base.mu) / base.rho) * k * k))
  const water = new Float32Array(count * 2)
  for (let i = 0; i < count; i++) {
    const g = i * surface.length
    water[2 * i] = ground[g]
    water[2 * i + 1] = ground[g + 1]
  }
  const mask = new Float64Array(2),
    wind = new Float64Array(stride)
  for (let i = 0; i < count; i++) {
    const g = i * surface.length,
      o = i * stride,
      j = i * n
    if (!ground[g]) continue
    const open = 1 - ground[g + 1]
    data[j + 6] = waveDepth
    if (open <= 0) continue
    const [x, y, z] = gridPoint(i)
    const axes = basis(x, y, z)
    const { east, south } = axes
    const current = ground.subarray(g + 8, g + 11)
    const local = field.data.subarray(o, o + 3)
    const u = Math.min(36, seaScale * Math.hypot(...local))
    data[j + 7] = u
    const follow = u ? dot(local, current) / Math.hypot(...local) : 0
    const relative = Math.max(0, u - follow)
    const bearing = (heading(local, axes) * paths) / 360
    let swell = 0,
      fx = 0,
      fy = 0,
      fz = 0,
      fetch = 0
    for (let a = 0; a < paths; a++) {
      const ca = Math.cos((a * tau) / paths),
        sa = Math.sin((a * tau) / paths)
      const dx = ca * east[0] + sa * south[0],
        dy = sa * south[1],
        dz = ca * east[2] + sa * south[2]
      const along = current[0] * dx + current[1] * dy + current[2] * dz
      const travel = Math.max(0, speed + along)
      if (!travel) continue
      // Backtrack along the great circle. Subdivide fast crossings so a
      // resolved coast cannot be skipped on small bodies.
      const angle = (travel * dt) / radius,
        steps = Math.ceil(angle / (Math.PI / 128))
      let transmission = open,
        energy = 0,
        reach = 0
      path: for (let h = 0; h < lags; h++) {
        let c, s, bx, by, bz
        for (let q = 1; q <= steps; q++) {
          const arc = angle * (h + q / steps)
          if (arc >= Math.PI) break path
          c = Math.cos(arc)
          s = Math.sin(arc)
          bx = c * x - s * dx
          by = c * y - s * dy
          bz = c * z - s * dz
          sampleGrid(water, 2, bx, by, bz, mask)
          if (mask[0] < 0.5 || mask[1] >= 0.5 * mask[0]) break path
          transmission *= (1 - mask[1] / mask[0]) ** (1 / steps)
          reach = arc * radius
        }
        transmission *= decay
        if (!past[h] || !swellPct) continue
        sampleGrid(past[h], stride, bx, by, bz, wind)
        // The tangent to the same path at the source differs from the
        // receiving tangent. Only following wind feeds this direction.
        const projected = wind[0] * (c * dx + s * x) + wind[1] * (c * dy + s * y) + wind[2] * (c * dz + s * z)
        const v = clamp(projected * scale, 0, 36)
        energy += (transmission * drag * v ** 3 * 0.006 * dt * (swellPct / 100)) / paths
      }
      // Interpolate fetch across the neighbouring wind bearings.
      const distance = Math.abs(bearing - a)
      fetch += reach * Math.max(0, 1 - Math.min(distance, paths - distance))
      swell += energy
      fx += energy * travel * dx
      fy += energy * travel * dy
      fz += energy * travel * dz
    }
    // A short wind sea builds over at most one tick of open-water fetch.
    const sea = open * drag * relative ** 3 * 0.006 * Math.min(seconds, fetch / Math.max(1, 0.4 * relative))
    const limit = stiffness * (Math.min(0.65 * waveDepth, 0.07 * wave) / 4) ** 2
    const retain = Math.min(1, limit / Math.max(1e-20, swell))
    data.set(
      [
        Math.min(sea, Math.max(0, limit - swell)),
        swell * retain,
        fx * retain,
        fy * retain,
        fz * retain,
        fetch,
      ],
      j,
    )
  }
  const tmp = new Float64Array(n)
  function sample(x, y, z, out = {}) {
    sampleGrid(data, n, x, y, z, tmp)
    const wet = tmp[6] / waveDepth
    if (wet < 0.5) return null
    for (let i = 0; i < n; i++) out[waveChannels[i]] = tmp[i] / wet
    // Bilinear interpolation can reintroduce a small radial flux.
    const radial = out.fluxXWm * x + out.fluxYWm * y + out.fluxZWm * z
    out.fluxXWm -= x * radial
    out.fluxYWm -= y * radial
    out.fluxZWm -= z * radial
    out.hsM = 4 * Math.sqrt((out.windSeaJm2 + out.swellJm2) / stiffness)
    return out
  }
  function recipe(site) {
    const sea = sample(...site.xyz)
    if (!sea) return null
    const xyz = site.xyz,
      axes = basis(...xyz),
      w = site.local
    sampleGrid(field.data, stride, ...xyz, wind)
    const flux = [sea.fluxXWm, sea.fluxYWm, sea.fluxZWm]
    const direction = Math.hypot(...flux) > 1e-6 ? flux : wind
    const angle = heading(direction, axes)
    const delta = Math.abs(heading(wind, axes) - angle)
    const current = [w.currentXMS, w.currentYMS, w.currentZMS]
    const along =
      dot(current, axes.east) * Math.cos((angle * tau) / 360) +
      dot(current, axes.south) * Math.sin((angle * tau) / 360)
    const ice = clamp(w.ice / w.wet)
    const hs = 4 * Math.sqrt(sea.swellJm2 / stiffness)
    return {
      tool: 'Hydros',
      version: 1,
      seed: site.seed,
      time: 0,
      axis: ['wind', 'force'],
      n: 4,
      base: {
        ...base,
        air,
        heading: angle,
        wind: clamp(sea.windMS, 0, 36),
        windAngle: Math.min(delta, 360 - delta),
        current: clamp(along, 0, 15),
        force: clamp((100 * hs) / (0.095 * wave), 0, 100),
        startT: ice > 0 ? freeze : w.liquidK,
        initialIce: 100 * ice,
      },
    }
  }
  return { data, sample, recipe, air, period, wave, speed, stiffness, shelter }
}
