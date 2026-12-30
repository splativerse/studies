import { heightKm, lidMax, soundingStep } from './decks.js'
import { pressureFed } from './source.js'
import { evolve } from './exchange.js'
import { atmosphere } from './parcel.js'
import { check } from './model.js'
import { coldFront, growthMinutes } from './front.js'
import { stream, variation } from './volume.js'

// Positions and widths in km. Layouts prescribe convergence geometry, not a
// dynamical solution. Cell centers are stable when the sounding changes.
export const systems = [
  ['Isolated cell', 24, 1, 0],
  ['Multicell cluster', 84, 26, 2],
  ['Squall line', 360, 180, 5],
  ['Convective complex', 600, 570, 8],
  ['Tropical cyclone', 1200, 1450, 44],
  ['Frontal cyclone', 3200, 2950, 27],
  ['Cold front', 108, 360, 0],
]
export function spanKm(type, p) {
  return type === 0 && p.deck ? Math.max(24, heightKm(p), 3 * p.width) : systems[type][1]
}
export const controls = {
  mixed: ['Mixed layer', 'km', 0.25, 3, 0.25],
  trop: ['Tropopause', 'km', 5, 14, 0.5],
  aloft: ['Humidity aloft', '%', 5, 100, 1],
  gradient: ['West → east', 'hPa/100 km', -3, 3, 0.1],
  relief: ['Ridge height', 'km', 0, 3, 0.1],
  wind: ['Wind speed', 'm/s', 0, 40, 1],
  low: ['Central deficit', 'hPa', 0, 80, 1],
}
export const layers = { mixed: 1.5, trop: 12, aloft: 65, gradient: 0.5, low: 8, relief: 0, wind: 12 }
export function validate(r) {
  if (r.tool !== 'Atmos systems' || r.version !== 1 || !Number.isInteger(r.type) || !systems[r.type])
    throw Error('Invalid system')
  check(r.seed, r.params)
  if (r.contrast !== undefined && (!Number.isFinite(r.contrast) || r.contrast < 0 || r.contrast > 16))
    throw Error('Invalid temperature contrast')
  if (r.growth !== undefined && typeof r.growth !== 'boolean') throw Error('Invalid growth')
  if (
    typeof r.coupled !== 'boolean' ||
    !Number.isInteger(r.minutes) ||
    r.minutes < 0 ||
    r.minutes > 60 ||
    r.minutes % (r.growth ? growthMinutes : 10)
  )
    throw Error('Invalid time or interaction setting')
  for (const [k, [, , lo, hi]] of Object.entries(controls))
    if (
      !Number.isFinite(r.layers[k]) ||
      r.layers[k] < lo ||
      r.layers[k] > (k === 'trop' ? lidMax(r.params) : hi)
    )
      throw Error('Invalid ' + k)
}
export function surface(r, x, z) {
  const span = systems[r.type][1],
    width = r.type === 4 ? span * 0.09 : Math.max(75, span * 0.19)
  return (
    r.params.pressure +
    (r.layers.gradient * x) / 100 -
    r.layers.low * Math.exp((-0.5 * (x * x + z * z)) / (width * width))
  )
}
export function elevation(r, x, z) {
  if (pressureFed(r.params)) return 0
  const width = Math.min(42, systems[r.type][1] * 0.095)
  const d = x / width - 0.43 * Math.sin(z / width) - 0.3 * Math.cos((z / width) * 2.2)
  return r.layers.relief * Math.exp(-0.5 * d * d) * (0.82 + 0.18 * Math.cos(z / width))
}
export function terrain(r, x, z) {
  const angle = ((r.params.bearing ?? 0) * Math.PI) / 180
  const run = r.layers.wind * 0.6
  const ground = elevation(r, x, z)
  const upwind = elevation(r, x - run * Math.cos(angle), z - run * Math.sin(angle))
  const lift = ground - upwind
  const env = atmosphere(r.params, r.layers)
  let pressure = surface(r, x, z) * 100
  for (let h = 0; h < ground * 1000; h += 100) {
    const step = Math.min(100, ground * 1000 - h)
    pressure = env.next(pressure, h + step / 2, step)
  }
  return {
    ground,
    pressure: pressure / 100,
    orographic: lift,
    temperature: env.temp(ground * 1000) - (r.params.liquid === 'water' ? 273.15 : 0),
  }
}
export function sounding(r, x, z) {
  const env = atmosphere(r.params, r.layers)
  const rows = []
  const dz = soundingStep(r.params) * 1000
  let p = surface(r, x, z) * 100
  for (let i = 0; i <= 160; i++) {
    const h = i * dz
    if (i) p = env.next(p, h - dz / 2, dz)
    const rho = env.density(p, h)
    rows.push({
      km: h / 1000,
      hPa: p / 100,
      kelvin: env.temp(h),
      humidity: env.humidity(h),
      rho,
      vertical: -10 * r.params.gravity * rho,
    })
  }
  return rows
}
const turn = 2 * Math.PI
// A Northern Hemisphere comma cloud. Positions are in km, with +Z south.
// Wind the inner edge around the low, then branch at a common occlusion
// point. The cold front curves away from the low before trailing southwest.
function frontalSites(count, rand) {
  const turnAngle = (rand() - 0.5) * 0.78
  const extent = 0.87 + 0.11 * rand()
  const wrap = 7.6 + rand() * 2.15
  const bend = 280 + rand() * 380
  const phase = rand() * turn
  const angle = -0.72
  const x0 = 680 * Math.cos(angle),
    z0 = 680 * Math.sin(angle)

  function spine(branch, t) {
    if (branch === 0) {
      const r = 34 + 646 * t ** 1.55
      const a = angle - (1 - t) * wrap
      return [r * Math.cos(a), r * Math.sin(a)]
    }
    if (branch === 1) {
      const u = 1 - t
      return [x0 + 3 * u * u * t * bend - t * t * (3 * u * 440 + t * 1360), z0 + 1810 * t]
    }
    return [x0 + 750 * t, z0 - 190 * Math.sin(Math.PI * t) + 150 * t * t]
  }

  return Array.from({ length: count }, () => {
    const choice = rand()
    const branch = choice < 0.58 ? 0 : choice < 0.87 ? 1 : 2
    const t = branch === 0 ? Math.sqrt(rand()) : rand()
    const [cx, cz] = spine(branch, t)
    const [nx, nz] = spine(branch, t + 0.0001)
    const dir = Math.atan2(nz - cz, nx - cx)
    const stripe = Math.floor(rand() * 6)
    const jitter = rand() + rand() + rand() - 1.5
    const width = branch === 0 ? 28 + 378 * t * t : branch === 1 ? 275 * (1 - t) ** 2 + 64 : 370 - 170 * t
    const wave =
      0.15 * Math.sin(t * 15 + phase) + 0.09 * Math.cos(t * 23 + stripe) + 0.045 * Math.cos(t * 56 + phase)
    const offset = width * ((stripe - 2.5) * 0.26 + 0.15 * jitter + wave)
    const x = cx - Math.sin(dir) * offset,
      z = cz + Math.cos(dir) * offset
    const fade = branch === 0 ? 0.41 + 0.59 * t : 1 - 0.93 * t * t
    const filament = 0.55 + 0.45 * Math.sin(phase + stripe * 4.2) ** 2
    return {
      x: extent * (x * Math.cos(turnAngle) - z * Math.sin(turnAngle)),
      z: extent * (z * Math.cos(turnAngle) + x * Math.sin(turnAngle)),
      spread: (2.5 + rand() * 4.2) * (0.35 + 0.9 * fade) * filament,
      sheet: branch !== 1 || rand() < 0.65,
      fade: fade * (0.5 + filament) * (0.74 + 0.26 * Math.cos(t * 31 + phase + stripe)),
    }
  })
}

function positions(type, rand) {
  const [, span, count] = systems[type]
  if (type === 5) return frontalSites(count, rand)
  if (type === coldFront)
    return Array.from({ length: count }, () => ({
      x: (rand() - 0.5) * span * 0.94,
      z: (rand() - 0.5) * span * 0.94,
      spread: 0.7 + rand() * 0.5,
    }))
  const normal = () => rand() + rand() + rand() - 1.5
  const points = []
  let x = 0,
    z = 0
  for (let i = 0; i < count; i++) {
    const t = i / count
    let spread = 1
    if (type === 1 && i) {
      x = normal() * 17
      z = normal() * 17
    }
    if (type === 2) {
      x = (t - 0.5) * span * 0.82
      z = 24 * Math.cos(x / 83) + 6 * Math.sin(x / 24) + normal() * 12 - 16
    }
    if (type === 3 || (type === 1 && i > 16)) {
      const group = Math.floor(i / 17)
      const a = group * 2.4,
        d = type === 1 ? 0.19 : 0.3 * Math.sqrt(group / 34)
      x = span * (Math.cos(a) * d + normal() * 0.087)
      z = span * (Math.sin(a) * d * 0.69 + normal() * 0.065)
    }
    if (type === 4) {
      const wall = i < 85,
        arm = i % 4
      const radius = wall ? 29 + normal() * 6 : 48 + 385 * rand() ** 1.25
      const a = wall ? turn * rand() : arm * 1.571 + 1.45 * Math.log(radius / 48) + normal() * 0.24
      x = radius * Math.cos(a)
      z = radius * Math.sin(a)
      spread = wall ? 1 : 1.6 + radius / 260
    }
    points.push({ x, z, spread })
  }
  return points
}

export function generate(r) {
  validate(r)
  const { seed, type, layers, params: p } = r
  const [name] = systems[type]
  const span = spanKm(type, p)
  const rand = stream(seed),
    points = positions(type, rand),
    cells = [],
    parts = []
  let total = 0,
    highest = 0
  const evolution = evolve(
    r,
    points.map((a) => ({ ...a, ...terrain(r, a.x, a.z) })),
  )
  const angle = ((p.bearing ?? 0) * Math.PI) / 180
  const ux = Math.cos(angle),
    uz = Math.sin(angle)
  for (const [site, s] of evolution.sites.entries()) {
    s.form = variation(seed, p, site)
    if (!s.depth) continue
    const { x, z, spread, strength } = s
    const { sheet, fade = 1 } = points[site]
    const base = s.base + s.ground
    const id = cells.length
    const random = stream((s.form.shapeSeed + 0x78b5299d) >>> 0)
    const depth = s.depth * (0.65 + 0.35 * strength)
    s.cloudTop = base + depth
    const top = base + depth
    if (type === 0) {
      cells.push({ x, z, base, top, site, pressure: s.pressure, work: s.work, first: 0, count: 0 })
      highest = top
      continue
    }
    random() // Original width draw, now independent of the lobe sequence.
    const scaleFactor =
      p.seededSize || p.sizeSeed !== undefined
        ? s.form.scale
        : 0.65 + stream((seed + Math.imul(site + 1, 0x78b5299d)) >>> 0)() * 0.7
    const radius = (p.width * 0.42 + depth * 0.23) * scaleFactor
    const drift = p.shear * depth * 0.13
    const retention = 0.25 + (0.75 * layers.aloft) / 100
    const tau = Math.min(600, s.tau) * retention * strength * fade
    const start = parts.length
    function add(x, y, z, a, b, c, peak, kind) {
      // Projected optical depth integral times area = integrated extinction.
      const mass = turn * a * c * peak * 1e6
      if (mass <= 0) return
      parts.push({ x, y, z, a, b, c, peak, mass, id, kind })
      total += mass
    }

    const detail = sheet ? 0 : type === 1 ? 40 : type < 4 || type === coldFront ? 14 : 8
    for (let i = 0; i < detail; i++) {
      const h = (i + 0.5) / detail
      const angle = turn * random(),
        d = radius * random() * (0.2 + p.texture / 90)
      const w = radius * (0.07 + 0.28 * random()) * (0.8 + h * 0.35)
      const b = Math.max(0.01, depth * Math.min(0.16, (h + 0.08) / 2, (1.08 - h) / 2))
      add(
        x + ux * drift * h + d * Math.cos(angle),
        base + h * depth,
        z + uz * drift * h + d * Math.sin(angle),
        w,
        b,
        w * (0.7 + 0.6 * random()),
        (tau * (0.1 + h) * 2.4) / detail,
        'core',
      )
    }
    // Broad outflow and elevated stratiform condensate bridge adjacent cores.
    const scale = spread * radius
    for (let i = 0; i < 5; i++) {
      const offset = i ? random() * scale * 2 : 0,
        a = random() * turn
      const w = scale * (0.38 + random() * 0.68)
      const trail = type === 2 ? -random() * 45 : type === 3 ? -random() * 26 : 0
      const tilt = type === 4 ? drift : drift * 1.8 + layers.wind * 0.28
      const elevation = i === 0 ? 0.68 : 0.81 + random() * 0.1
      const gain = (sheet ? 0.043 : type === 1 ? 0.002 : 0.008) * retention * (0.22 + 0.78 * s.free)
      add(
        x + ux * tilt + offset * Math.cos(a),
        base + depth * elevation,
        z + uz * tilt + trail + offset * Math.sin(a),
        w * 1.32,
        depth * (i ? 0.05 : 0.12),
        w,
        (tau * gain) / spread ** 1.2,
        'outflow',
      )
    }
    highest = Math.max(top, highest)
    cells.push({
      x,
      z,
      base,
      top,
      site,
      pressure: s.pressure,
      work: s.work,
      first: start,
      count: parts.length - start,
    })
  }
  return { recipe: r, name, span, cells, parts, highest, total, evolution }
}
