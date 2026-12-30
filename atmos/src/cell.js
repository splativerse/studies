import { heightKm } from './decks.js'
import { planeBackground } from './receiver.js'
import { feedingRegion } from './foot.js'
import { outflow, crown } from './anvil.js'
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js'
import { column } from './parcel.js'
import { clamp, stream } from './volume.js'
import { projectBodies, interior, refine } from './bodies.js'
import { light, render, interpolate } from './render.js'

// Rebuild the local sounding at fine vertical spacing. This generator has
// no dependency on the overview primitives. Positions in metres, Y up.
export function cellVolume(scene, site, n = 160) {
  const { seed, params: p, layers, minutes } = scene.recipe
  const a = scene.evolution.sites[site]
  if (!a || !Number.isInteger(n) || n < 12 || n > 256) throw Error('Invalid site or resolution')
  const local = {
    ...p,
    pressure: a.pressure,
    temp: a.temperature + a.lower,
    rh: a.rh,
    cap: Math.max(0.1, p.cap - a.ground),
    lift: a.lift,
    vertical: 0,
    heat: p.heat * a.strength,
  }
  const state = column(local, 25, { ...layers, trop: layers.trop - a.ground, upper: a.upper })
  const base = a.ground * 1000 + (state.base ?? 0),
    depth = a.depth ? Math.max(0, Math.min(state.depth, a.cloudTop * 1000 - base)) : 0
  const width = a.form.widthKm * 1000,
    wind = ((p.bearing ?? 0) * Math.PI) / 180
  const ux = Math.cos(wind),
    uz = Math.sin(wind)
  // Steady source with older parcels farther downwind. A co-moving source
  // would translate uniformly, without the age-dependent trail.
  const travel = layers.wind * Math.min(220, depth / 24)
  const drift = p.shear * depth * 0.13 + travel,
    dx = drift * ux,
    dz = drift * uz
  const radius = Math.min(0.55 * width + 0.22 * depth, 0.85 * width + depth * 0.11)
  const trail = travel * 0.43
  const anvil = outflow(local, state, depth, layers.wind, radius)
  const extension = anvil ? anvil.length * 1.2 : 0
  const extent = [
    3.4 * radius + Math.abs(dx) + (extension + 2 * trail) * Math.abs(ux),
    Math.max(1, depth * 1.1),
    3.4 * radius + Math.abs(dz) + (extension + 2 * trail) * Math.abs(uz),
  ]
  const origin = [
    a.x * 1000 + dx / 2 - extent[0] / 2,
    base - depth * 0.05,
    a.z * 1000 + dz / 2 - extent[2] / 2,
  ]
  const step = extent.map((x) => x / n),
    sigma = new Float32Array(n ** 3)
  const v = {
    n,
    origin,
    extent,
    step,
    params: p,
    local,
    layers,
    ground: a.ground * 1000,
    wind: layers.wind,
    vertical: p.vertical,
    seed,
    form: a.form,
    site,
    sigma,
    state,
    bodies: [],
    heading: [ux, uz],
    anvil,
  }
  if (!depth) return v
  const rand = stream(a.form.shapeSeed)
  const noise = new SimplexNoise({ random: rand })
  const N = noise.noise3d.bind(noise)
  const clock = minutes / 60
  const turbulence = p.texture / 100
  const densityScale =
    (3 / (2 * state.liquidDensity * p.radius * 1e-6)) * (0.25 + (0.75 * layers.aloft) / 100)
  // Independent thermals, each with several buoyant bubbles. Their widths
  // and vertical radii share the same local length scale. Compact spherical
  // caps are warped by advected noise and clipped by the parcel envelope.
  const bubbles = []
  const towers = p.seededSize || p.shapeSeed !== undefined ? 6 + Math.floor(rand() * 11) : 11
  for (let k = 0; k < towers; k++) {
    const angle = 2.4 * k + 0.6 * rand(),
      d = k ? (0.42 + 0.48 * rand()) * radius : 0
    const reach = k ? 0.3 + 0.59 * rand() : 1
    const phase = rand()
    const size = radius * (k ? 0.16 + 0.14 * rand() : 0.34)
    for (let j = 0; j < 6; j++) {
      const age = (j / 6 + phase + clock * (0.72 + phase * 0.6)) % 1
      const h = reach * (0.08 + 0.86 * age)
      const curl = angle + 0.28 * Math.sin(age * 7 + phase * 6)
      const offset = d * (0.55 + age * 0.55)
      const rad = size * (0.63 + 0.42 * Math.sin(Math.PI * age)) * (0.85 + 0.22 * rand())
      const x = Math.cos(curl) * offset,
        z = Math.sin(curl) * offset
      bubbles.push({ x, z, h, rad })
      for (let i = 0; i < 6; i++) {
        const az = rand() * 2 * Math.PI
        const rise = rand() * 1.3 - 0.35
        const dist = rad * Math.sqrt(1 - rise * rise) * 0.96
        bubbles.push({
          x: x + dist * Math.cos(az),
          z: z + dist * Math.sin(az),
          h: h + (rise * rad) / (depth + radius * 0.45),
          rad: rad * (0.28 + 0.35 * rand()),
        })
      }
    }
  }
  for (const b of bubbles) {
    const vertical = (b.rad * depth) / Math.max(depth, radius * 0.7)
    const length = b.rad + trail * b.h * b.h * Math.min(1, b.rad / (radius * 0.22))
    const scale = 1.34
    if (b.h <= 0 || b.h >= 1) continue
    v.bodies.push({
      x: a.x * 1000 + b.x + dx * b.h,
      y: base + depth * b.h,
      z: a.z * 1000 + b.z + dz * b.h,
      length: length * scale,
      width: b.rad * scale,
      vertical: Math.min(vertical * scale, depth * Math.min(b.h, 1 - b.h) * 1.5),
      slope: drift / depth,
    })
  }
  const foot = feedingRegion(v, radius, depth, base, a.x * 1000, a.z * 1000, dx, dz)
  const shape = new Float32Array(n * n)
  for (let y = 0; y < n; y++) {
    const h = ((y + 0.5) * 1.1) / n - 0.05
    if (h <= 0 || h >= 1) continue
    const q = (state.base + h * depth) / state.dz,
      i = Math.floor(q)
    const water = state.profile[i].water + (state.profile[i + 1].water - state.profile[i].water) * (q - i)
    const pressure = state.profile[i].p + (state.profile[i + 1].p - state.profile[i].p) * (q - i)
    const rise = (state.baseP - pressure) / foot.spanPa
    const dry = 1 - foot.humidity(state.base + h * depth)
    const edgeLoss = dry * (0.18 + 0.42 * turbulence)
    const factor = densityScale * water * clamp(h * 22) * clamp((1 - h) * 22)
    shape.fill(-1)
    for (const b of bubbles) {
      if (b.h <= 0 || b.h >= 1) continue
      const dy = ((h - b.h) * Math.max(depth, radius * 0.7)) / b.rad
      if (Math.abs(dy) > 1.4) continue
      const x0 = (b.x + dx * (h - 0.5)) / step[0] + n / 2 - 0.5,
        z0 = (b.z + dz * (h - 0.5)) / step[2] + n / 2 - 0.5
      const length = b.rad + trail * b.h * b.h * Math.min(1, b.rad / (radius * 0.22))
      const rx = length / step[0],
        rz = length / step[2]
      for (let z = Math.max(0, Math.floor(z0 - 1.42 * rz)); z <= Math.min(n - 1, z0 + 1.42 * rz); z++) {
        const m = 1 - dy * dy,
          vz = (z - z0) * step[2]
        for (let x = Math.max(0, Math.floor(x0 - 1.42 * rx)); x <= Math.min(n - 1, x0 + 1.42 * rx); x++) {
          const vx = (x - x0) * step[0]
          shape[x + z * n] = Math.max(
            shape[x + z * n],
            m - ((ux * vx + uz * vz) / length) ** 2 - ((ux * vz - uz * vx) / b.rad) ** 2,
          )
        }
      }
    }
    const t = (depth * h) / radius - clock * 0.8
    for (let z = 0; z < n; z++)
      for (let x = 0; x < n; x++) {
        let s = shape[x + z * n]
        if (s < -0.85 && rise > 1.5) continue
        const u = ((x + 0.5 - n / 2) * step[0]) / radius,
          w = ((z + 0.5 - n / 2) * step[2]) / radius
        // Pressure distance above saturation ties the skirt to the
        // sounding. Lift its perimeter where dilution delays condensation.
        let radial = 0
        if (rise <= 1.5) {
          const rx = (u * radius - dx * (h - 0.5)) / foot.width
          const rz = (w * radius - dz * (h - 0.5)) / foot.width
          radial = rx * rx + rz * rz
          if (radial > 2.6 && s < -0.85) continue
        }
        const low = N(3 * u, 3 * t, 3 * w)
        const mid = N(9 * u, 9 * t, 9 * w)
        const high = N(21 * u, 21 * t, 21 * w) + 0.46 * N(42 * u, 42 * t, 42 * w)
        let onset = 1
        if (rise <= 1.5) {
          const curl = turbulence * (0.34 * low + 0.19 * mid)
          const arch = foot.detached ? 0.32 + 0.5 * dry : 0.02 + 0.15 * dry
          const delay = arch * clamp(radial, 0, 1.4) * (1 - curl) + (foot.detached ? 0.12 : 0.02) * (1 - low)
          onset = clamp((rise - delay) * (foot.detached ? 3.2 : 9) + Math.max(0, rise - 1) * 2)
          const dome = 1.16 - radial - (rise - (foot.detached ? 0.52 : 0.2)) ** 2 * 1.6 + curl
          s = Math.max(s, dome)
        }
        const billow = (0.22 + turbulence) * (0.51 * low + 0.34 * mid + 0.18 * high)
        const rim = clamp(1.55 * (s + billow - 0.08 - edgeLoss * clamp(1 - s) * (1 + 0.6 * high)))
        sigma[x + n * (y + n * z)] =
          factor * onset * rim * rim * clamp(0.58 + 0.22 * low + 0.24 * mid + 0.14 * high)
      }
  }
  if (anvil) crown(v, a.x * 1000 + dx, base + depth, a.z * 1000 + dz, radius, depth, N)
  return v
}

export function reference(scene, site) {
  if (scene.reference?.site !== site) scene.reference = cellVolume(scene, site)
  return scene.reference
}
export function fieldFor(v, view) {
  let field = v
  if (view.profile && view.profile !== 'reference') {
    const subdivision = view.profile === 'bezier' ? (view.subdivision ?? 0.5) : 0
    if (
      v.proxy?.subdivision !== subdivision ||
      v.proxy?.profile !== view.profile ||
      v.proxy?.hardness !== view.hardness
    )
      v.proxy = projectBodies(v, view.profile, view.hardness, 4, subdivision)
    field = v.proxy
    if (view.quality > 0) {
      if (field.refined?.quality !== view.quality) field.refined = refine(v, field, view.quality)
      field = field.refined
    }
  }
  if (view.internal) {
    const at = [Math.floor(v.n * 0.5), Math.round((view.lamp ?? 0.55) * (v.n - 1)), Math.floor(v.n * 0.5)]
    if (field.lamp !== at[1]) {
      field.inside = interior(field, at)
      field.lamp = at[1]
    }
  }
  return field
}
export function cellMap(scene, view, w, h, section) {
  const v = reference(scene, view.site)
  const source = fieldFor(v, view)
  const { origin, step, n, sigma } = source
  const tau = new Float32Array(w * h)
  const tilt = (view.tilt * Math.PI) / 180 || 0
  const s = Math.sin(tilt),
    c = Math.cos(tilt)
  const pixels = new Uint8ClampedArray(4 * w * h)
  if (section || view.plane) {
    const toIndex = (km, i) => (km * 1000 - origin[i]) / step[i] - 0.5
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const x = toIndex(view.cx + view.span * ((i + 0.5) / w - 0.5), 0)
        const y = toIndex(section ? heightKm(v.params) * (1 - (j + 0.5) / h) : view.level, 1)
        const z = toIndex(section ? view.z : view.cz + view.span * ((j + 0.5) / h - 0.5), 2)
        if (Math.min(x, y, z) < 0 || Math.max(x, y, z) >= n - 1) continue
        const a = x | 0,
          b = y | 0,
          d = z | 0
        tau[i + w * j] = 1000 * interpolate(sigma, a + n * (b + n * d), n, x - a, y - b, z - d)
      }
  } else {
    if (!view.internal) source.lighting ??= light(source)
    const far = 50000 + view.span * 1000
    const back = [0, c, s],
      up = [0, s, -c],
      right = [1, 0, 0]
    const eye = [view.cx * 1000, origin[1] + source.extent[1] / 2 + far * c, view.cz * 1000 + far * s]
    const image = render(
      source,
      view.internal ? source.inside : source.lighting,
      { eye, back, up, right, tau, ortho: view.span * 1000 },
      w,
      h,
    )
    pixels.set(image)
  }
  const floor =
    view.floor && !section && !view.plane && !view.internal
      ? planeBackground(v.params, v.seed, view, w, h, origin[1] + source.extent[1] / 2, source)
      : null
  for (let i = 0; i < tau.length; i++) {
    const j = i * 4,
      t = tau[i],
      cut = section || view.plane
    const alpha = cut ? 1 - Math.exp(-t) : pixels[j + 3] / 255
    const bg = section ? [12, 34, 52] : v.params.liquid === 'methane' ? [77, 49, 34] : [16, 46, 69]
    const colors = cut ? [250 * clamp(0.17 * t), 174 + 50 * alpha, 255 - 142 * clamp(0.1 * t)] : null
    for (let k = 0; k < 3; k++)
      pixels[j + k] =
        (floor ? floor[i * 3 + k] : bg[k]) * (1 - alpha) + (colors ? colors[k] : pixels[j + k]) * alpha
    pixels[j + 3] = 255
  }
  return { pixels, tau }
}
