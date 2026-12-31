// Air on a unit sphere. Longitudes increase from +X toward +Z, north is +Y.
// Integrate Cartesian tangent velocity (planet radii/tick) and two tracers.
// Only the diagnostic output has physical units. No renderer or clock here.
import { clamp, stream } from './volume.js'

const { sin, cos, PI, sqrt } = Math
const tau = 2 * PI
export const width = 128,
  height = 65,
  seconds = 10800,
  radiusM = 6371000
export const channels = [
  'vxMS',
  'vyMS',
  'vzMS',
  'tempC',
  'rhPct',
  'convergenceS',
  'liftKm',
  'shearMSKm',
  'front',
]
export const stride = channels.length
const count = width * height,
  step = tau / width
const prime = 16,
  overlap = 8,
  period = prime + overlap
export const climate = { seed: 1729, humidity: 74, temperature: 21, pressure: 1000, lift: 1, shear: 1 }
// Signed jet and spin reverse their respective contributions. Band scale
// multiplies latitude frequency, with 1 reproducing the Atmos experiment.
export const jets = {
  classic: 'Broad currents',
  trades: 'Trades and westerlies',
  alternating: 'Counter-flowing jets',
  rings: 'Latitude rings',
  single: 'One reverse band',
}
export const systems = {
  classic: 'Original forcing',
  paired: 'Highs and lows',
  cyclones: 'Cyclones',
  highs: 'Anticyclones',
}
export const circulation = {
  jets: 'classic',
  systems: 'classic',
  exchange: 1,
  counterflow: 1,
  ringExchange: 0.25,
  ovalChance: 0,
  ovalRate: 5,
  polar: 0,
  lobes: 0,
  crown: 0,
  radiusKm: 6371,
  bands: 1,
  jet: 1,
  eddies: 14,
  vortexCore: 1,
  spin: 1,
  drift: 1,
  inflow: 1,
}
export const circulationLimits = {
  exchange: [0, 1],
  counterflow: [0, 1.5],
  ringExchange: [0, 1],
  ovalChance: [0, 100],
  ovalRate: [-12, 12],
  polar: [0, 2],
  lobes: [0, 8],
  crown: [0, 8],
  radiusKm: [500, 120000],
  bands: [0.25, 6],
  jet: [-3, 3],
  eddies: [0, 24],
  vortexCore: [0.3, 1],
  spin: [-2, 2],
  drift: [-3, 3],
  inflow: [0, 2],
}
export const gridPoint = (i) => points.subarray(3 * i, 3 * i + 3)
export { read as sampleGrid }
const points = new Float64Array(count * 3)
for (let j = 0; j < height; j++) {
  const y = sin(j * step - PI / 2),
    r = sqrt(1 - y * y)
  for (let i = 0; i < width; i++) points.set([cos(i * step) * r, y, sin(i * step) * r], (j * width + i) * 3)
}

function validate(p) {
  for (const [key, min, max] of [
    ...Object.entries(circulationLimits).map(([key, limits]) => [key, ...limits]),
    ['seed', 0, 4294967295],
    ['humidity', 0, 100],
    ['temperature', -5, 38],
    ['pressure', 0, 2000],
    ['lift', 0, 2],
    ['shear', 0, 2],
  ]) {
    if (!Number.isFinite(p[key]) || p[key] < min || p[key] > max) throw Error('Invalid ' + key)
  }
  if (!Object.hasOwn(jets, p.jets) || !Object.hasOwn(systems, p.systems)) throw Error('Invalid circulation')
  if (!Number.isInteger(p.crown) || !Number.isInteger(p.lobes)) throw Error('Invalid polar count')
  if (p.dayHours !== undefined && (!Number.isFinite(p.dayHours) || p.dayHours < 2 || p.dayHours > 1000))
    throw Error('Invalid rotation period')
  if (!Number.isInteger(p.eddies)) throw Error('Invalid eddies')
  if (!Number.isInteger(p.seed) || (p.pressure && p.pressure < 500)) throw Error('Invalid seed or pressure')
}

// Periodic longitude, explicit pole rows. Direction need not have unit length.
function read(data, n, x, y, z, out) {
  const u = Math.atan2(z, x) / step + width
  const v = Math.atan2(y, sqrt(x * x + z * z)) / step + (height - 1) / 2
  const i = Math.floor(u),
    j = Math.min(height - 2, Math.max(0, Math.floor(v)))
  const a = (j * width + (i % width)) * n,
    b = (j * width + ((i + 1) % width)) * n
  const du = u - i,
    dv = v - j,
    row = n * width
  for (let k = 0; k < n; k++)
    out[k] =
      (1 - dv) * ((1 - du) * data[a + k] + du * data[b + k]) +
      dv * ((1 - du) * data[a + row + k] + du * data[b + row + k])
  return out
}

export function sample(field, x, y, z, out = new Float64Array(stride)) {
  const norm = x * x + y * y + z * z
  if (!(norm > 0) || !Number.isFinite(norm)) throw Error('Expected a direction')
  read(field.data, stride, x, y, z, out)
  // Interpolating neighbouring tangent vectors introduces a radial component.
  const dot = (out[0] * x + out[1] * y + out[2] * z) / norm
  out[0] -= x * dot
  out[1] -= y * dot
  out[2] -= z * dot
  return out
}

// Follow a snapshot of the lower wind with a midpoint step. The caller
// provides the tangent sample at (x,y,z) in scratch. Negative h traces upwind.
// h converts metres per second to radii travelled during the step.
export function windStep(field, x, y, z, h, scratch) {
  sample(field, x + 0.5 * h * scratch[0], y + 0.5 * h * scratch[1], z + 0.5 * h * scratch[2], scratch)
  x += h * scratch[0]
  y += h * scratch[1]
  z += h * scratch[2]
  const inv = 1 / sqrt(x * x + y * y + z * z)
  scratch[0] = x * inv
  scratch[1] = y * inv
  scratch[2] = z * inv
}

// Distort spacing monotonically so each interval wraps the planet, with
// no cuts in longitude. Adjacent jets can also run in the same direction.
// Indices -12..12 cover the allowed band frequency including polar margins.
export function ringLayout(p) {
  const rng = stream(p.seed ^ 0x7d35ca4)
  const offset = tau * rng()
  let sign = 1
  const rates = Array.from({ length: 25 }, () => {
    if (rng() < 0.85) sign = -sign
    return 0.042 * p.jet * sign * (0.46 + 0.89 * rng())
  })
  function phase(y) {
    const a = 5.6 * p.bands * y
    return a + 0.63 * sin(0.58 * a + offset) + 0.19 * sin(1.2 * a - offset)
  }
  function sample(y, out) {
    const q = phase(y) / PI + 12
    const j = Math.floor(q)
    const t = clamp((q - j - 0.5) / (0.44 + 0.38 * p.ringExchange) + 0.5)
    out.left = rates[j]
    out.right = rates[j + 1]
    out.blend = t * t * (3 - 2 * t)
    return out
  }
  return { phase, sample }
}

// Earth-calibrated artistic width. A longer day widens the tropical belt.
// The forcing is a near-surface wind pattern, not a three-cell heat solver.
export function tradeEdge(p) {
  return clamp(30 * sqrt(((p.dayHours ?? 24) / 24) * (6371 / p.radiusKm)), 16, 55)
}
function sources(p) {
  const rng = stream(p.seed)
  const phase = rng() * tau
  const storms = Array.from({ length: p.eddies }, (_, i) => {
    const y = (i % 2 ? -1 : 1) * (0.28 + 0.53 * rng())
    return {
      y,
      r: sqrt(1 - y * y),
      lon: phase + i * 2.39996 + 0.55 * rng(),
      drift: 0.008 + 0.009 * rng(),
      scale: 0.43 + 0.36 * rng(),
      spin: (i % 3 ? 1 : -1) * Math.sign(y) * (0.42 + 0.21 * rng()),
      phase: tau * rng(),
    }
  })
  for (const [i, e] of storms.entries()) {
    e.low = 1
    if (p.systems === 'classic') continue
    e.low = p.systems === 'highs' || (p.systems === 'paired' && i % 4 >= 2) ? -1 : 1
    // In this longitude convention, +Z is east at +X.
    e.spin = -e.low * Math.sign(e.y) * Math.abs(e.spin)
  }
  for (const sign of [-1, 1])
    for (let i = 0; i < p.crown; i++) {
      const r = 0.31
      storms.push({
        r,
        y: sign * sqrt(1 - r * r),
        lon: phase + (i * tau) / p.crown,
        drift: sign * 0.004,
        scale: 0.17,
        spin: -sign * 1.16,
        phase: phase + i,
        low: 1,
      })
    }
  // A separate lottery keeps transient tracks and ring speeds unchanged.
  const draw = stream(p.seed ^ 0xbe10)
  if (draw() < p.ovalChance / 100) {
    const sign = draw() < 0.5 ? -1 : 1
    for (let n = 1; n <= 2; n++) {
      const y = sign * (n === 1 ? 1 : -1) * (0.23 + 0.29 * draw())
      const lon = tau * draw()
      const scale = 0.145 + 0.07 * draw()
      const aspect = 1.38 + 0.53 * draw()
      const r = sqrt(1 - y * y)
      storms.push({
        oval: n,
        r,
        y,
        lon,
        scale,
        aspect,
        stretch: (1 - 1 / (aspect * aspect)) / (r * r),
        drift: (draw() - 0.5) * 0.009,
        // Signed angular rate in the stretched east/north coordinates.
        spin: Math.sign(y) * p.ovalRate * (PI / 180) * (seconds / 3600),
        low: p.ovalRate < 0 ? 1 : -1,
      })
      if (draw() > 0.25) break
    }
  }
  // The original tangential speed r(1-r²)² peaks at r = 1/√5
  // in units of storm radius. A rational falloff moves that peak to
  // q/√5 at the same speed. Keep the peak at least 1.5 grid steps out.
  for (const e of storms) {
    if (e.oval) continue
    const q = Math.min(1, Math.max(p.vortexCore, (1.5 * step * sqrt(5)) / e.scale))
    const q2 = q * q
    const falloff = (5 * (1 - q2)) / (1 + 0.6 * q2)
    e.core =
      q < 1
        ? {
            q2,
            falloff,
            amplitude: q * (1 + falloff / 5) * (0.8 / (1 - q2 / 5)) ** 2,
            eye: e.low > 0 ? ((1 - q) / 0.7) * Math.min(1, Math.abs(p.spin)) : 0,
          }
        : null
  }
  const edge = tradeEdge(p)
  const trades =
    p.jets === 'trades'
      ? { tropical: sin((edge * PI) / 180), polar: sin(((45 + edge / 2) * PI) / 180) }
      : null
  return {
    phase,
    storms,
    p,
    trades,
    reverse: 0.24 * sin(phase),
    rings: p.jets === 'rings' ? ringLayout(p) : null,
  }
}

function position(storms, tick) {
  for (const v of storms) {
    const theta = v.lon + tick * v.drift
    v.x = cos(theta) * v.r
    v.z = sin(theta) * v.r
    v.strength = v.oval ? 1 : 0.8 + 0.2 * sin(v.phase + 0.048 * tick)
  }
}

// Re-evaluate the prescribed tracks at absolute (including fractional) time.
// Slots are independent of visibility, grid resolution and the current frame.
export function stormTracks(settings, tick) {
  if (!settings.pressure) return []
  const { storms } = sources(settings)
  position(storms, tick * settings.drift)
  return storms.map((e, i) => {
    const polar = i >= settings.eddies
    const slot = e.oval ?? (polar ? ((i - settings.eddies) % settings.crown) + 1 : i + 1)
    const family = e.oval ? 'P' : polar ? (e.y > 0 ? 'N' : 'S') : 'V'
    return {
      id: 'ventus1/' + settings.seed + '/' + family + slot,
      slot: family + slot,
      ...(e.oval && { persistent: true, aspect: e.aspect, stretch: e.stretch }),
      xyz: [e.x, e.y, e.z],
      kind: e.low > 0 ? 'low' : 'high',
      scale: e.scale,
      strength: e.strength,
      spin: e.oval ? e.spin : e.spin * settings.spin,
    }
  })
}

// A smooth moving equilibrium shared by both models. Local pressure systems
// supply rotation and inward flow. A latitude jet crosses the air-mass boundary.
function forcing({ phase, storms, p, trades, reverse, rings }, tick, a) {
  tick *= p.drift
  const angle = phase + tick * 0.011,
    c = cos(angle),
    s = sin(angle)
  position(storms, tick)
  const strip = {}
  for (let i = 0; i < count; i++) {
    const x = points[3 * i],
      y = points[3 * i + 1],
      z = points[3 * i + 2]
    const u = c * x + s * z,
      v = c * z - s * x
    const latitude = y * p.bands
    let jet = p.jet * (0.009 - 0.027 * cos(5.6 * latitude) + 0.012 * sin(11 * latitude + 4 * u))
    let edge = 0
    let barrier = 0
    if (rings) {
      const { left, right, blend: f } = rings.sample(y, strip)
      jet = left + f * (right - left)
      barrier = 4 * f * (1 - f)
      edge = (barrier * Math.abs(right - left)) / 0.084
    } else if (trades) {
      const lat = Math.abs(y) + 0.02 * sin(6 * u + 5 * v + tick * 0.034)
      const low = Math.tanh(14 * (lat - trades.tropical))
      const high = Math.tanh(20 * (trades.polar - lat))
      const sign = Math.min(low, high)
      jet = 0.032 * p.jet * (sign >= 0 ? sign : sign * p.counterflow)
      edge = (1 - sign * sign) * Math.abs(p.jet) * 0.42
    } else if (p.jets !== 'classic') {
      // A steep sign change gives adjoining streams opposite velocities.
      // Seeded meanders along the interface feed small cross-stream eddies.
      const lat = y + 0.014 * sin(8 * u + 5 * v + tick * 0.026)
      const profile =
        p.jets === 'single' ? (Math.abs(lat - reverse) - 0.48 / p.bands) * 19 : 1.9 * cos(5.6 * p.bands * lat)
      const sign = Math.tanh(profile)
      jet = 0.042 * p.jet * sign
      edge = (1 - sign * sign) * Math.abs(p.jet)
    }
    let vx = -jet * z,
      vy = 0,
      vz = jet * x,
      wet = 0
    if (edge) {
      const wave = sin(13 * u + 10 * v + 6 * y + 0.047 * tick)
      const cross = 0.018 * edge * wave
      vx -= cross * x * y
      vy += cross * (1 - y * y)
      vz -= cross * z * y
      wet += edge * (0.3 + 0.55 * wave)
    }
    if (p.polar && Math.abs(y) > 0.75) {
      const r = sqrt(x * x + z * z)
      const theta = Math.atan2(z, x) - phase - 0.004 * tick
      const delta = p.lobes ? tau / p.lobes : tau
      const sector = theta - delta * Math.round(theta / delta)
      // Follow the sides of a regular polygon, including a radial component.
      const shape = p.lobes >= 3 && y > 0
      const radius = shape ? 0.29 / cos(sector) : 0.29
      const ring = Math.exp(-(((r - radius) / 0.053) ** 2))
      const eye = Math.exp(-((r / 0.145) ** 2))
      const turn = p.polar * (0.56 * eye + 0.19 * ring)
      const radial = shape ? turn * Math.tan(sector) * ring : 0
      vx += -z * turn + x * radial
      vz += x * turn + z * radial
      vy -= (r * r * radial) / y
      wet += p.polar * (1.25 * ring - 0.65 * eye)
    }
    for (const e of storms) {
      const d = x * e.x + y * e.y + z * e.z
      if (e.oval) {
        // Flatten the chord metric east-west. Turn along its contours and
        // displace the background jet, leaving a moist rim around a dry core.
        const east = e.x * z - e.z * x
        const t = (2 * (1 - d) - e.stretch * east * east) / (e.scale * e.scale)
        if (t >= 4) continue
        const dx = e.x - e.stretch * east * e.z,
          dz = e.z + e.stretch * east * e.x
        const gain = Math.max(0, 1 - t) ** 2
        // Couple tangential velocity into the jets beyond the cloud rim.
        // The aspect factor converts the metric gradient to angular rate.
        // Smoothly taper the exterior circulation to zero at two radii.
        const spin = (e.spin * e.aspect * (1 - t / 4) ** 2) / (1 + 2 * t)
        const keep = 1 - gain * (1 + 2 * t)
        vx = keep * vx + spin * (e.y * z - dz * y)
        vy = keep * vy + spin * (dz * x - dx * z)
        vz = keep * vz + spin * (dx * y - e.y * x)
        wet = keep * wet + e.low * gain * (1.6 - 9 * t)
        continue
      }
      const radius2 = (2 * (1 - d)) / (e.scale * e.scale)
      const w = 1 - radius2
      if (w <= 0) continue
      const gain = w * w * e.strength
      let turn = gain,
        eye = 0
      if (e.core) {
        const core = e.core
        turn *= core.amplitude / (core.q2 + core.falloff * radius2)
        // Reduce moisture and reverse convergence inside a tight low.
        // Keep rising air just outside the eye and leave highs divergent.
        eye = core.eye * Math.max(0, 1 - (7 * radius2) / core.q2) ** 2
      }
      const spin = turn * e.spin * p.spin,
        pull = 0.067 * turn * p.inflow * e.low * (1 - 2 * eye)
      vx += spin * (e.y * z - e.z * y) + pull * (e.x - d * x)
      vy += spin * (e.z * x - e.x * z) + pull * (e.y - d * y)
      vz += spin * (e.x * y - e.y * x) + pull * (e.z - d * z)
      wet += gain * (e.low - 1.7 * eye)
    }
    // Limit cross-jet transport at interfaces without damping the zonal wind.
    if (barrier && Math.abs(y) < 1) {
      const delta = vy * barrier * (1 - p.ringExchange)
      vx += (delta * y * x) / (1 - y * y)
      vz += (delta * y * z) / (1 - y * y)
      vy -= delta
    }
    if (p.exchange < 1 && Math.abs(y) < 0.28) {
      // Suppress only the northward component, leaving the eastward jet.
      const delta = vy * (1 - p.exchange) * Math.exp(-((y / 0.115) ** 2))
      vx += (delta * y * x) / (1 - y * y)
      vz += (delta * y * z) / (1 - y * y)
      vy -= delta
    }
    const k = 5 * i
    a[k] = vx
    a[k + 1] = vy
    a[k + 2] = vz
    const lat =
      y + 0.105 * sin(5 * u + 2 * v) + 0.075 * cos(7 * v - 3 * u + tick * 0.019) + 0.04 * sin(11 * u + 8 * v)
    a[k + 3] = Math.tanh((0.51 - Math.abs(lat)) * 8)
    a[k + 4] =
      0.52 * sin(6 * v + 3 * u + 8 * y) +
      0.31 * cos(10 * u - 7 * v + 4 * y) +
      0.21 * sin(17 * y + 9 * v) +
      0.65 * wet
  }
}

// Forced, damped surface Burgers flow. Advect velocity by itself, project
// into the new tangent plane, and replenish heat and moisture continuously.
// No pressure projection: local compression is a useful lift signal.
function advance(state, target, viscosity) {
  const old = state.current,
    next = state.scratch,
    tmp = new Float64Array(5)
  for (let i = 0; i < count; i++) {
    const k = i * 5,
      x = points[3 * i],
      y = points[3 * i + 1],
      z = points[3 * i + 2]
    read(old, 5, x - old[k], y - old[k + 1], z - old[k + 2], tmp)
    // Explicit meridional diffusion across the latitude strips. A convex
    // stencil keeps each channel bounded. Reproject velocity after mixing.
    if (viscosity && i >= width && i < count - width) {
      const row = 5 * width
      for (let c = 0; c < 5; c++) tmp[c] += viscosity * (old[k - row + c] + old[k + row + c] - 2 * tmp[c])
    }
    const d = x * tmp[0] + y * tmp[1] + z * tmp[2]
    next[k] = 0.54 * (tmp[0] - x * d) + 0.46 * target[k]
    next[k + 1] = 0.54 * (tmp[1] - y * d) + 0.46 * target[k + 1]
    next[k + 2] = 0.54 * (tmp[2] - z * d) + 0.46 * target[k + 2]
    next[k + 3] = 0.979 * tmp[3] + 0.021 * target[k + 3]
    next[k + 4] = 0.96 * tmp[4] + 0.04 * target[k + 4]
  }
  state.scratch = old
  state.current = next
  state.tick++
}

function diagnose(raw, p, data) {
  const speed = (p.radiusKm * 1000) / seconds
  const a = new Float64Array(5),
    b = new Float64Array(5)
  for (let i = 0; i < count; i++) {
    const k = 5 * i,
      o = stride * i
    const x = points[3 * i],
      y = points[3 * i + 1],
      z = points[3 * i + 2]
    // An orthonormal tangent frame also works at the polar caps.
    const r = sqrt(x * x + z * z),
      ex = r ? -z / r : 1,
      ez = r ? x / r : 0
    let div = 0,
      gradient = 0
    for (let axis = 0; axis < 2; axis++) {
      const dx = axis ? -y * ez : ex,
        dy = axis ? r : 0,
        dz = axis ? y * ex : ez
      read(raw, 5, x + dx * step, y + dy * step, z + dz * step, a)
      read(raw, 5, x - dx * step, y - dy * step, z - dz * step, b)
      div += ((a[0] - b[0]) * dx + (a[1] - b[1]) * dy + (a[2] - b[2]) * dz) / (2 * step)
      gradient += (a[3] - b[3]) ** 2
    }
    const heat = raw[k + 3],
      moisture = raw[k + 4]
    const front = clamp(sqrt(gradient) * 1.35) * Math.exp(-12 * heat * heat)
    const convergence = clamp(-div * 8, -1, 1)
    const shear = clamp(
      p.shear * (0.35 + 4.1 * front + Math.hypot(raw[k], raw[k + 1], raw[k + 2]) * 35),
      0,
      8,
    )
    data[o] = raw[k] * speed
    data[o + 1] = raw[k + 1] * speed
    data[o + 2] = raw[k + 2] * speed
    data[o + 3] = clamp(p.temperature + heat * 7 - 16 * y * y, -5, 38)
    data[o + 4] = clamp(p.humidity * (0.85 + 0.25 * moisture + 0.14 * front + 0.055 * convergence), 0, 100)
    data[o + 5] = -div / seconds
    data[o + 6] = clamp(
      p.lift * (0.24 + 1.39 * front + 0.78 * convergence + 0.47 * moisture + 0.37 * Math.max(0, heat)),
      0,
      4,
    )
    data[o + 7] = shear
    data[o + 8] = front
  }
}

// Overlap two finite histories. A seek starts from the same absolute
// forcing ticks as playback, even at an epoch boundary. Keep at most two.
export function createFlow(settings = {}) {
  const p = Object.freeze({ ...climate, ...circulation, ...settings })
  validate(p)
  const src = sources(p),
    target = new Float32Array(count * 5)
  const windows = new Map()
  let forcingTick
  return function frame(mode, tick) {
    if (!['analytic', 'fluid'].includes(mode) || !Number.isSafeInteger(tick) || tick < 0 || tick > 4294967295)
      throw Error('Expected analytic or fluid and a uint32 tick')
    const field = { mode, tick, settings: p, data: new Float32Array(count * stride), steps: 0 }
    if (!p.pressure) return field
    function history(start) {
      let state = windows.get(start)
      if (!state || state.tick > tick) {
        const current = new Float32Array(target.length)
        forcing(src, start - prime, current)
        state = { tick: start - prime, current, scratch: new Float32Array(target.length) }
        windows.set(start, state)
      }
      while (state.tick < tick) {
        if (forcingTick !== state.tick + 1) {
          forcingTick = state.tick + 1
          forcing(src, forcingTick, target)
        }
        advance(state, target, src.rings ? 0.12 * p.ringExchange : 0)
        field.steps++
      }
      return state.current
    }
    let raw = target
    if (mode === 'analytic') {
      forcing(src, tick, target)
      forcingTick = tick
    } else {
      const t = tick % period,
        start = tick - t
      const other = start + (t < overlap ? -period : period)
      for (const key of windows.keys()) if (key !== start && key !== other) windows.delete(key)
      raw = history(start)
      if (t < overlap) {
        const previous = history(start - period),
          f = t / overlap,
          w = f * f * (3 - 2 * f)
        for (let i = 0; i < target.length; i++) target[i] = previous[i] * (1 - w) + raw[i] * w
        raw = target
        forcingTick = undefined
      } else {
        // Warm the next window alongside playback so the boundary costs
        // no extra integration steps. Both paths share the current forcing.
        history(other)
      }
    }
    diagnose(raw, p, field.data)
    return field
  }
}
