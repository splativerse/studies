import { isChannel, tint } from './layers.js'
import { exposedLand, groundColor, landClimate, shelfColor } from './terrain-color.js'
import { precipitation } from './deposits.js'
// A single orthographic projection for catalogue, inspector and headless PNGs.
// The display texture stays in body coordinates as the air moves over it.
import { sample, stride } from '../../atmos/src/flow.js'
import { weather } from '../../atmos/src/weather.js'
import { noiseField, clamp, mix } from '../../atlas/paint.js'

export function render(field, n, longitude = 0, layer = 'cloud', latitude = 0, zoom = 1) {
  const { settings, medium, boundary, terrain } = field
  const equator = landClimate(field)
  const diagnostic = isChannel(layer) && terrain?.layers
  const { at } = weather(field)
  // Wind trails only need the tangent velocity. Skip moisture detail and
  // parcel thresholds unless a local profile overrides the wind.
  const wind = layer === 'wind' && !field.stormAdjust ? new Float64Array(stride) : null
  const waves = layer === 'waves' && field.waves
  const rates = {},
    w = {},
    air = !!settings.pressure,
    gas = field.belts,
    methane = medium === 'methane'
  // Unresolved clouds blend into a common haze at low orbital contrast.
  // The upper layer inspector still shows the full sampled veil.
  const contrast = gas && layer === 'cloud' ? gas.contrast : 1
  const lon = (longitude * Math.PI) / 180,
    c = Math.cos(lon),
    s = Math.sin(lon)
  const tilt = (latitude * Math.PI) / 180,
    ct = Math.cos(tilt),
    st = Math.sin(tilt)
  const pixels = new Uint8ClampedArray(n * n * 4),
    opacity = new Float32Array(n * n)
  const noise = noiseField(998)
  const reliefM = terrain?.layers ? new Float32Array(n * n) : null
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const k = j * n + i,
        p = k * 4
      const u = (2 * i + 1 - n) / (0.94 * n * zoom),
        up = (n - 2 * j - 1) / (0.94 * n * zoom),
        r = u * u + up * up
      if (r > 1) {
        if (air && r < 1.1) {
          const rim = gas ? gas.high : [96, 169, 229]
          pixels.set([rim[0], rim[1], rim[2], 92 * Math.exp(-55 * (r - 1))], p)
        }
        continue
      }
      const d = Math.sqrt(1 - r),
        forward = ct * d - st * up,
        y = ct * up + st * d,
        x = c * forward - s * u,
        z = c * u + s * forward
      if (diagnostic) {
        const rgb = tint(layer, diagnostic.sample([z, y, x]))
        const light = 0.66 + 0.34 * d
        pixels.set([rgb[0] * light, rgb[1] * light, rgb[2] * light, 255], p)
        continue
      }
      if (layer === 'pressure' || layer === 'gradient') {
        const map = field.stormMap
        map.at(x, y, z, w)
        const a = w.anomalyHpa / map.baseline
        const slope = (w.gradient * settings.radiusKm) / (100 * map.baseline)
        const light = 0.55 + 0.45 * d
        const bands = clamp(1 - Math.abs(a * 400 - Math.round(a * 400)) * 16) * clamp(slope * 27)
        const warm = a > 0
        const t = layer === 'gradient' ? 1 - Math.exp(-15 * slope) : 1 - Math.exp(-125 * Math.abs(a))
        const red = layer === 'gradient' ? 16 + 231 * t * t : mix(24, warm ? 255 : 45, t)
        const green = layer === 'gradient' ? 32 + 193 * t : mix(38, warm ? 155 : 173, t)
        const blue = layer === 'gradient' ? 56 + 130 * Math.sin(t * Math.PI) : mix(58, warm ? 60 : 252, t)
        const line = layer === 'gradient' ? 0 : bands * 54
        pixels.set([red * light + line, green * light + line, blue * light + line, 255], p)
        continue
      }
      if (layer === 'waves') {
        const sea = waves && waves.sample(x, y, z, w)
        const light = 0.55 + 0.45 * d
        if (!sea) {
          const h =
            1 +
            0.22 * noise(16 * x, 16 * y, 16 * z) +
            0.1 * noise(48 * x, 48 * y, 48 * z) +
            0.48 * boundary.sample(x, y, z, w).heightKm
          pixels.set([63 * h * light, 67 * h * light, 70 * h * light, 255], p)
        } else {
          const energy = sea.windSeaJm2 + sea.swellJm2
          const warm = clamp((sea.windSeaJm2 / Math.max(1e-10, energy) - 0.2) * 2.5)
          const gain = 1 - Math.exp(-sea.hsM * 2)
          const ice = boundary.sample(x, y, z, w).ice / Math.max(w.wet, 0.001)
          const red = mix(9 + gain * mix(24, 255, warm), 202, ice)
          const green = mix(35 + gain * mix(215, 120, warm), 221, ice)
          const blue = mix(72 + gain * mix(153, -40, warm), 241, ice)
          pixels.set([red * light, green * light, blue * light, 255], p)
        }
        continue
      }
      if (wind) sample(field, x, y, z, wind)
      else at(x, y, z, w)
      if (!air) boundary.sample(x, y, z, w)
      const sun = gas
        ? 0.16 + 0.87 * Math.sqrt(clamp(-0.47 * u + 0.26 * up + 0.88 * d))
        : 0.12 + 0.9 * Math.pow(clamp(-0.65 * u + 0.37 * up + 0.68 * d), 0.72)
      const limb = air ? (1 - d) ** 3 : 0
      let red, green, blue
      if (layer === 'front') {
        red = 23 + 232 * w.front
        green = 36 + 190 * clamp(w.lift / (gas ? 35 : 3))
        blue = 52 + (145 * w.rh) / 100
      } else if (layer === 'wind') {
        const east = wind
          ? (x * wind[2] - z * wind[0]) / (Math.hypot(x, z) || 1)
          : Math.cos((w.bearing * Math.PI) / 180) * w.wind
        const scale = clamp((Math.abs(east) * 10800) / (settings.radiusKm * 60))
        red = 23 + (east > 0 ? 221 : 4) * scale
        green = 41 + 119 * scale
        blue = 58 + (east < 0 ? 193 : 2) * scale
      } else if (layer === 'current') {
        const speed = Math.hypot(w.currentXMS, w.currentYMS, w.currentZMS)
        red = 28 + 106 * (1 - w.wet) + 164 * w.ice
        green = 49 + 53 * (1 - w.wet) + 128 * clamp(speed) + 148 * w.ice
        blue = 48 + 82 * w.wet + 72 * clamp(speed) + 92 * w.ice
      } else if (layer === 'supply') {
        red = 30 + 195 * clamp(-w.riseKm)
        green = 44 + 194 * clamp(w.riseKm)
        blue = 62 + 238 * w.fetch
      } else {
        if (gas) {
          const fine = gas.filaments(x, y, z, w, field.tick, n * zoom)
          red = gas.color(w, 0) + fine
          green = gas.color(w, 1) + fine
          blue = gas.color(w, 2) + fine
        } else {
          const footprintM = (2000 * settings.radiusKm) / (0.94 * n * zoom * Math.sqrt(Math.max(0.05, d)))
          const pt = reliefM ? terrain.sample(x, y, z, footprintM) : terrain.sample(x, y, z)
          const grain =
            0.54 * noise(61 * x, 61 * y, 61 * z) + 0.26 * noise(171 * x, 171 * y, 171 * z) + 0.37 * pt.texture
          const sea = pt.wet && boundary.mask !== 'dry'
          if (sea) {
            const shallow = reliefM ? shelfColor(pt.heightM) : clamp(1 - w.wet + 0.05 * grain)
            const gloss = 60 * Math.pow(clamp(-0.34 * u + 0.2 * up + 0.916 * d), 82)
            const ice = clamp(w.ice / Math.max(0.01, w.wet) + 0.14 * grain * w.ice)
            red = mix((methane ? 57 : 6) + gloss, 201 + 18 * grain, ice)
            green = mix((methane ? 31 : 45 + 39 * w.supply) + 98 * shallow + gloss, 221 + 16 * grain, ice)
            blue = mix((methane ? 27 : 94 + 45 * shallow) + gloss, 238 + 14 * grain, ice)
          } else {
            const h = clamp(w.heightKm / 4 + 0.14 * grain)
            const dry = clamp(
              1.3 - 1.15 * w.fetch - 0.007 * settings.humidity + 0.4 * pt.texture + 0.17 * grain,
            )
            const rock = air ? (methane ? 1 : dry) : 0.8
            red = 62 + 126 * rock + 33 * grain + 35 * h
            green = 99 + 37 * rock + 28 * grain + 29 * h
            blue = 62 + 25 * rock + 21 * grain + 57 * h
            // Approximate the projected width of a 3 km summit at the
            // limb and disc centre. Only attenuate its preview contrast.
            const summit = clamp(3000 / footprintM) ** 2
            const reliefHeight = reliefM ? pt.heightM - (1 - summit) * pt.geology.lavaM : 0
            if (reliefM && air) {
              const height = boundary.mask === 'flat' ? 0 : Math.max(0, reliefHeight)
              reliefM[k] = height
              const rise = i && j ? height - (reliefM[k - n - 1] || height) : 0
              const shade = 1 + (0.43 * rise) / Math.hypot(Math.min(600, footprintM * 0.35), rise)
              ;[red, green, blue] = groundColor(height, rock).map((c) => c * shade)
              const dust = terrain.layers.dust * rock
              if (dust && boundary.mask !== 'flat') {
                const t = 1 + (rise * 0.71) / Math.hypot(115000 / n, rise)
                const sand =
                  (170 + 32 * grain + 20 * pt.texture + clamp(pt.geology.craterSedimentM / 80) * 24) * t
                red = mix(red, sand, dust)
                green = mix(green, sand * 0.66, dust)
                blue = mix(blue, sand * 0.42, dust)
              }
            }
            if (equator !== null) {
              const metres = reliefM ? reliefM[k] : w.heightKm * 1000
              ;[red, green, blue] = exposedLand([red, green, blue], equator, y, metres)
            }
            if (!air) {
              const shade = (pt.rgb[0] + pt.rgb[1] + pt.rgb[2]) / 3 + 38 * pt.texture + 28 * grain + 32 * h
              red = shade * 1.06
              green = shade
              blue = shade * 0.93
              if (reliefM) {
                const { basalt = 0, impactM } = pt.geology
                // Suppress subpixel cone exaggeration in the orbital hillshade.
                const h = (reliefM[k] = reliefHeight)
                const dx = (reliefM[k - 1] || h) - h,
                  dy = (reliefM[k - n] || h) - h
                const slope = (dx * 0.72 + dy * 0.54) / Math.hypot(160000 / n, dx, dy)
                const albedo =
                  168 -
                  78 * basalt +
                  28 * pt.texture +
                  grain * (30 - 19 * basalt) +
                  Math.min(36, Math.max(0, impactM) * 0.12)
                const light = albedo * Math.max(0.09, Math.min(1.38, 0.9 - 0.75 * slope))
                red = light * 1.04
                green = light
                blue = light * (0.95 + 0.07 * basalt)
                // Only the small summit gets a dark accent. A broad volcanic
                // sheet stays close in value and hue to its surroundings.
                const renewal = terrain.layers.resurfacing
                if (renewal) {
                  const { blanketM, lavaM, regional, age } = pt.geology
                  const ash = clamp(blanketM / 450)
                  const vent = summit * clamp(lavaM / 1500)
                  const tint = clamp(0.2 + regional * 0.56 + age * 0.51 + grain * 0.21)
                  const tone = light * (1.08 - 0.07 * ash - 0.21 * vent)
                  red = mix(red, tone * (1.02 + 0.05 * ash), renewal)
                  green = mix(green, tone * (0.99 + 0.025 * tint - 0.04 * ash), renewal)
                  blue = mix(blue, tone * (0.96 - 0.1 * tint - 0.066 * ash), renewal)
                }
              }
            }
            if (reliefM) {
              const { shell, stain, grain: iceGrain, regional } = pt.geology
              const frost = (164 + 27 * regional + 18 * iceGrain + 22 * grain) * (1 - 0.06 * stain)
              red = mix(red, frost, shell) * (1 - 0.09 * stain)
              green = mix(green, frost * (0.97 - 0.12 * regional), shell) * (1 - 0.19 * stain)
              blue = mix(blue, frost * (0.95 - 0.23 * regional), shell) * (1 - 0.24 * stain)
            }
            if (methane) {
              green *= 0.79
              blue *= 0.62
            }
          }
          if (field.deposits && !sea) {
            const cover = clamp(w.snowCover / Math.max(0.1, 1 - w.wet))
            const snow = clamp(cover + (grain - 0.1) * cover * (1 - cover) * 2)
            const frozen =
              layer === 'deposits' ? clamp(w.persistentSnowCover / Math.max(0.001, w.snowCover)) : 0
            red = mix(red, 235 - 118 * frozen + grain * 18, snow)
            green = mix(green, 243 - 37 * frozen + grain * 16, snow)
            blue = mix(blue, 249 + grain * 10, snow)
          }
          if (layer === 'deposits' && sea) {
            const ice = clamp(w.ice / Math.max(0.1, w.wet))
            red = mix(red, 53 + grain * 18, ice)
            green = mix(green, 207 + grain * 18, ice)
            blue = mix(blue, 183 + grain * 18, ice)
          }
          if (layer === 'precipitation') {
            const { rain, snow } = precipitation(w, medium, rates)
            const t = 1 - Math.exp(-0.85 * (rain + snow))
            const solid = snow / Math.max(1e-6, rain + snow)
            red = mix(0.34 * red, 40 + 195 * solid, t)
            green = mix(0.4 * green, 210 + 28 * solid, t)
            blue = mix(0.5 * blue, 151 + 104 * solid, t)
          }
        }
        if (layer === 'cloud' || layer === 'upper') {
          const low =
            layer === 'upper' ? 0 : w.cover * clamp(0.69 + 0.2 * w.tower + 0.36 * w.detail) * (gas ? 0.48 : 1)
          const high = (field.upper?.sample(x, y, z) ?? 0) * clamp(0.72 + 0.28 * w.detail)
          const a = (opacity[k] = contrast * (low + (1 - low) * high * (gas ? 0.69 : 1)))
          const relief = a - (opacity[k - n - 1] || 0)
          const cloudLight =
            (gas ? 0.09 + 0.91 * sun : 0.56 + 0.44 * sun) * (0.96 + (gas ? 0.14 : 0.36) * relief)
          const shadow = 1 - (gas ? 0.13 : 0.46) * (opacity[k - 2 * n - 2] || 0)
          const haze = gas ? gas.tint(w) * (1 - 0.4 * high) : 0
          red = mix(red * shadow * sun, mix(240, red, haze) * cloudLight, a)
          green = mix(green * shadow * sun, mix(methane ? 215 : 246, green, haze) * cloudLight, a)
          blue = mix(blue * shadow * sun, mix(methane ? 175 : 253, blue, haze) * cloudLight, a)
        } else {
          red *= sun
          green *= sun
          blue *= sun
        }
        red += limb * (gas ? gas.high[0] * 0.16 : methane ? 139 : 63)
        green += limb * (gas ? gas.high[1] * 0.17 : 110)
        blue += limb * (gas ? gas.high[2] * 0.19 : methane ? 56 : 164)
      }
      pixels[p] = red
      pixels[p + 1] = green
      pixels[p + 2] = blue
      pixels[p + 3] = 255
    }
  return pixels
}
