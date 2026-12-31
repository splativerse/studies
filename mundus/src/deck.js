import { bulk } from '../../atmos/src/bulk.js'
import { defaults } from '../../atmos/src/model.js'
import { deckParams } from '../../atmos/src/decks.js'
import { clamp, noiseField, mix } from '../../atlas/paint.js'

// h is km above the middle reference level. The bulk gas scale height
// comes from the local Atmos column. The opacity and diffuse attenuation
// are preview controls, independent of display exposure and transient light.
export function lightColumn(site, medium, p, nightFlux) {
  const deck = deckParams(medium)
  const params = site.recipe?.params ?? {
    ...defaults,
    ...deck,
    gravity: p.gravity ?? deck.gravity,
    pressure: p.launchHpa ?? deck.pressure,
  }
  const H = bulk(params).height / 1000
  const mu = Math.sin((p.elevation * Math.PI) / 180)
  const tau = (h) => p.opacity * Math.exp(-h / H)
  const sunlight = (h) => Math.exp(-tau(h) / mu)
  const ambient = (h) => params.flux * (0.84 * sunlight(h) + 0.16 * Math.exp(-0.52 * tau(h)))
  const floor = nightFlux ?? params.flux * 10 ** -p.night
  if (!(floor > 0 && floor < params.flux && mu > 0 && p.opacity > 0))
    throw Error('Expected a positive night reference below the incident flux, solar elevation and opacity')
  let lo = -12 * H,
    hi = 12 * H
  if (ambient(lo) > floor || ambient(hi) < floor) throw Error('Night level is outside the supported column')
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (ambient(mid) < floor) lo = mid
    else hi = mid
  }
  return { H, tau, ambient, sunlight, floor, limit: hi, incident: params.flux }
}

// Local kilometre-scale realization around a fixed opportunity. X is east,
// Z south. The cloud mask has no lighting or camera terms.
export function deckScene(planet, p) {
  const { field } = planet,
    site = planet.sites[p.site],
    w = site.local
  const light = lightColumn(site, field.medium, p)
  const noise = noiseField(site.seed ^ Math.imul(37, Math.round(light.incident)))
  const wind = (w.bearing * Math.PI) / 180
  const east = w.wind * Math.cos(wind),
    south = w.wind * Math.sin(wind)
  const travel = p.flight * 0.001
  const offsetX = -travel * east,
    offsetZ = -travel * (south + 220)
  const highSpeed = field.upper ? p.upperMS * Math.hypot(site.xyz[0], site.xyz[2]) : 0
  const overcast = clamp(0.55 * w.cover + (0.45 * w.rh) / 100)
  const strength = clamp(w.rh / 60)
  function cover(x, z, y = 0) {
    x += 0.31 * y + 1.15 * noise(0.26 * x, 0.33 * z, 0.49 * y)
    z += 0.24 * y + 0.85 * noise(0.25 * z, 0.37 * x, 0.37 * y)
    const curl = noise(x * 0.052, z * 0.054)
    const mass =
      0.55 * noise(x * 0.081, z * 0.102 + 0.32 * curl) +
      0.29 * noise(x * 0.21, z * 0.21) +
      0.16 * noise(x * 0.49, z * 0.47)
    const hole = clamp(
      (p.gaps * 0.01 - 0.41 * overcast - 0.2 - mass + 0.13 * noise(x * 0.46, z * 0.53, y * 0.45)) * 4,
    )
    return strength * (1 - hole)
  }
  // Angular coordinates for the long, thin upper bands use the upper wind.
  const yaw = Math.atan2(south, east + highSpeed)
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  function wisps(x, z) {
    if (!field.upper || !strength) return 0
    x -= travel * highSpeed
    const u = (c * x + s * z) * 0.035,
      v = (c * z - s * x) * 0.29
    const bend = v + 1.45 * noise(0.82 * u, 0.23 * v)
    const strand = 0.55 * noise(u, bend) + 0.35 * noise(2 * u, 3 * bend) + 0.19 * noise(3 * u, 9 * bend)
    return strength * p.coupling * clamp(0.16 + strand + site.veil * 0.8)
  }
  function density(x, y, z) {
    if (y < -6 || y > 10 || !strength) return 0
    const a = cover(x, z, y)
    if (!a) return 0
    const plume = clamp(2.35 * noise(x * 0.12, z * 0.12, 3) - 0.68)
    const top = 0.26 + plume * (4 + 7 * w.tower) + 1.2 * noise(x * 0.22, z * 0.22)
    if (y > top + 1.7) return 0
    const f =
      0.93 * noise(x * 0.51, y * 0.57, z * 0.51) +
      0.47 * noise(x * 1.17, y * 1.24, z * 1.17) +
      0.26 * noise(x * 2.72, y * 2.79, z * 2.72) +
      0.2 * noise(x * 6.12, y * 6.29, z * 6.12) +
      0.095 * noise(x * 12.1, y * 13, z * 12.7)
    return a * clamp((top - y) * 0.77 + f - 0.25) * clamp(y + 6)
  }
  return { site, light, cover, wisps, density, offsetX, offsetZ }
}

export function vista(planet, p, width) {
  const height = Math.floor(width * 0.56)
  const linear = new Float32Array(width * height * 3)
  const { field } = planet
  const { light, cover, wisps, density, site, offsetX, offsetZ } = deckScene(planet, p)
  const { H, tau, ambient, incident, limit } = light
  const origin = Math.max(limit, p.altitude)
  const pitch = (p.pitch * Math.PI) / 180,
    cp = Math.cos(pitch),
    sp = Math.sin(pitch)
  const heading = (p.heading * Math.PI) / 180,
    ch = Math.cos(heading),
    sh = Math.sin(heading)
  const { high, color: channel, tint } = field.belts
  const color = high.map((q, i) => mix(channel(site.local, i), q, 0.25) / 255)
  const iceColor = color.map((q) => 0.84 * mix(1, q, tint(site.local)))
  const haze = color.map((q, i) => mix(q, [0.51, 0.69, 0.95][i], 0.37))
  const pulse =
    p.lightning === 'on'
      ? Math.max(0, Math.cos((p.flight / 9 + (site.seed % 47) / 47) * Math.PI * 2)) ** 10
      : 0
  const sun = (p.elevation * Math.PI) / 180
  const sx = -0.64 * Math.cos(sun),
    sy = Math.sin(sun),
    sz = -0.768 * Math.cos(sun)
  // Localized cloud-to-cloud illumination from the deep storm layer.
  // Keep sources in the parcel frame as the camera moves past them.
  const flash = noiseField(site.seed ^ 0x879)
  const observer = ambient(origin) / incident
  const R = field.settings.radiusKm
  for (let j = 0; j < height; j++)
    for (let i = 0; i < width; i++) {
      const k = (j * width + i) * 3
      const u = ((2 * i + 1 - width) / width) * 1.12,
        v = ((height - 1 - 2 * j) / width) * 1.12
      const norm = 1 / Math.hypot(1, u, v)
      const dy = (sp + cp * v) * norm,
        forward = (cp - sp * v) * norm
      const dx = ch * u * norm + sh * forward,
        dz = sh * u * norm - ch * forward
      const dot = clamp(dx * sx + dy * sy + dz * sz)
      let r = 0,
        g = 0,
        b = 0,
        T = 1
      let t = 0.11
      const deep = dy < 0
      for (let m = 0; m < 90 && T > 0.009 && t < 155; m++) {
        const h = origin + t * dy + (t * t * (1 - dy * dy)) / (2 * R)
        if (h < limit) break
        const x = offsetX + t * dx,
          z = offsetZ + t * dz
        const rho = density(x, h, z)
        const step =
          h < -7
            ? Math.min(10, (-6 - h) * 0.65)
            : (rho > 0.01 ? 0.115 + 0.009 * t : 0.16 + 0.057 * t) * (width < 250 ? 1.6 : 1)
        const fog = step * (tau(h) / H + 0.012 * Math.exp(-Math.abs(h) / 18))
        const cloud = step * rho * 2.35
        const extinction = fog + cloud
        const alpha = 1 - Math.exp(-extinction)
        const air = ambient(h) / incident
        const shine = air * (0.66 + 1.45 * dot ** 9)
        const scatter = (T * alpha) / extinction
        r += scatter * fog * haze[0] * shine
        g += scatter * fog * haze[1] * shine
        b += scatter * fog * haze[2] * shine
        if (cloud > 0) {
          const shade =
            1.7 * density(x + sx * 0.42, h + sy * 0.42, z + sz * 0.42) +
            2.7 * density(x + sx * 1.6, h + sy * 1.6, z + sz * 1.6)
          const direct = light.sunlight(h) * Math.exp(-shade)
          const fill = air * (0.18 + 0.22 * Math.exp(-0.46 * shade))
          const l = scatter * cloud
          const top = clamp(h * 0.18) * 0.78
          r += l * (direct * mix(color[0], 1, top) * 1.7 + fill * color[0])
          g += l * (direct * mix(color[1], 1, top) * 1.52 + fill * color[1])
          b += l * (direct * mix(color[2], 1, top) * 1.38 + fill * color[2])
        }
        T *= 1 - alpha
        t += step
        if (h > 10 && dy > 0) break
        if (h < -6 && deep) break
      }
      if (deep) {
        const h = Math.max(limit, Math.min(origin - 6, -0.85 * H)),
          distance = (origin - h) / -dy
        const x = offsetX + dx * distance,
          z = offsetZ + dz * distance
        const deepLight = (0.045 * ambient(h)) / incident
        const pockets = pulse
          ? clamp(0.49 + 0.69 * flash(x * 0.078, z * 0.078) + 0.21 * flash(x * 0.22, z * 0.22))
          : 0
        const windows = pulse ? (1 - cover(x * 0.17, z * 0.17)) * 2.5 * pockets ** 5 : 0
        const glow =
          pulse * windows * Math.exp(-0.7 * tau(h)) * clamp(site.local.rh / 80) * clamp((origin - limit) / 5)
        const l = T * Math.exp((-Math.max(0, tau(h) - tau(origin)) * 0.27) / -dy)
        r += l * (deepLight * color[0] + 0.55 * glow)
        g += l * (deepLight * color[1] + 0.72 * glow)
        b += l * (deepLight * color[2] + 1.55 * glow)
      } else {
        const d = 13 - origin
        const distance = (2 * d) / (dy + Math.sqrt(dy * dy + (2 * d) / R))
        const ice = wisps(offsetX + dx * distance, offsetZ + dz * distance) * Math.exp(-distance * 0.018)
        const solar = dot ** 1400 * 1.7 + dot ** 13 * 0.38
        const glow = T * observer
        const skyline = 0.105 + 0.48 * Math.exp(-dy * 8)
        r += glow * (haze[0] * skyline + solar + ice * iceColor[0])
        g += glow * (haze[1] * skyline + solar * 0.98 + ice * iceColor[1])
        b += glow * (haze[2] * (skyline + 0.11) + solar * 0.94 + ice * iceColor[2])
      }
      // Near the travel limit the deep atmosphere fills the field of
      // view. Fade to a local diffuse estimate instead of exposing a
      // sharp clipping plane when the observer reaches the last sample.
      const diffuse = clamp(1 - (origin - limit) / (0.18 * H))
      if (diffuse) {
        const sky = observer * (0.45 + 0.29 * dy + 0.19 * dot ** 4)
        r = mix(r, haze[0] * sky, diffuse)
        g = mix(g, haze[1] * sky, diffuse)
        b = mix(b, haze[2] * sky, diffuse)
      }
      linear[k] = r
      linear[k + 1] = g
      linear[k + 2] = b
    }
  return { linear, width, height, origin, light }
}

// Display only. Compress highlights above 70% before the preview curve.
export function display(linear, exposure) {
  const gain = 2 ** exposure
  const pixels = new Uint8ClampedArray((linear.length / 3) * 4)
  for (let i = 0, j = 0; i < linear.length; i += 3, j += 4) {
    for (let c = 0; c < 3; c++) {
      const l = Math.max(0, linear[i + c] * gain)
      pixels[j + c] = 255 * Math.sqrt(l < 0.7 ? l : 1 - 0.09 / (l - 0.4))
    }
    pixels[j + 3] = 255
  }
  return pixels
}
