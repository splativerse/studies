// A single orthographic projection for catalogue, inspector and headless PNGs.
// The display texture stays in body coordinates as the air moves over it.
import { weather } from '../../atmos/src/weather.js'
import { noiseField, clamp, mix } from '../../atlas/paint.js'

export const palettes = {
  jovian: [
    [100, 48, 29],
    [246, 211, 166],
  ],
  saturn: [
    [149, 102, 65],
    [254, 230, 181],
  ],
  uranus: [
    [31, 107, 135],
    [151, 220, 213],
  ],
  neptune: [
    [13, 32, 93],
    [50, 125, 210],
  ],
}

export function render(field, n, longitude = 0, layer = 'cloud', latitude = 0) {
  const { settings, medium, boundary, terrain } = field
  const { at } = weather(field)
  const waves = layer === 'waves' && field.waves
  const w = {},
    air = !!settings.pressure,
    gas = palettes[medium],
    methane = medium === 'methane'
  const lon = (longitude * Math.PI) / 180,
    c = Math.cos(lon),
    s = Math.sin(lon)
  const tilt = (latitude * Math.PI) / 180,
    ct = Math.cos(tilt),
    st = Math.sin(tilt)
  const pixels = new Uint8ClampedArray(n * n * 4),
    opacity = new Float32Array(n * n)
  const noise = noiseField(998)
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const k = j * n + i,
        p = k * 4
      const u = (2 * i + 1 - n) / (0.94 * n),
        up = (n - 2 * j - 1) / (0.94 * n),
        r = u * u + up * up
      if (r > 1) {
        if (air && r < 1.1) {
          pixels.set([96, 169, 229, 92 * Math.exp(-55 * (r - 1))], p)
        }
        continue
      }
      const d = Math.sqrt(1 - r),
        forward = ct * d - st * up,
        y = ct * up + st * d,
        x = c * forward - s * u,
        z = c * u + s * forward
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
      at(x, y, z, w)
      if (!air) boundary.sample(x, y, z, w)
      const sun = 0.12 + 0.9 * Math.pow(clamp(-0.65 * u + 0.37 * up + 0.68 * d), 0.72)
      const limb = air ? (1 - d) ** 3 : 0
      let red, green, blue
      if (layer === 'front') {
        red = 23 + 232 * w.front
        green = 36 + 190 * clamp(w.lift / (gas ? 35 : 3))
        blue = 52 + (145 * w.rh) / 100
      } else if (layer === 'wind') {
        const east = Math.cos((w.bearing * Math.PI) / 180) * w.wind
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
          // Latitudinal shear, perturbed by the same local displacement as the cells.
          const v =
            y - (0.7 * Math.sin((w.bearing * Math.PI) / 180) * w.wind * 10800) / (settings.radiusKm * 1000)
          const phase = 5.6 * settings.bands * v + 0.27 * w.detail
          const east = Math.cos((w.bearing * Math.PI) / 180) * w.wind
          const belt = Math.tanh((east * 10800) / (settings.radiusKm * 27))
          const f = clamp(
            0.48 +
              0.29 * belt +
              0.08 * Math.sin(phase * 2.5) +
              0.1 * w.detail +
              0.08 * noise(7 * x, 143 * v, 7 * z),
          )
          red = mix(gas[0][0], gas[1][0], f)
          green = mix(gas[0][1], gas[1][1], f)
          blue = mix(gas[0][2], gas[1][2], f)
        } else {
          const pt = terrain.sample(x, y, z)
          const grain =
            0.54 * noise(61 * x, 61 * y, 61 * z) + 0.26 * noise(171 * x, 171 * y, 171 * z) + 0.37 * pt.texture
          if (pt.wet && boundary.mask !== 'dry') {
            const shallow = clamp(1 - w.wet + 0.05 * grain)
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
            if (!air) {
              const shade = (pt.rgb[0] + pt.rgb[1] + pt.rgb[2]) / 3 + 38 * pt.texture + 28 * grain + 32 * h
              red = shade * 1.06
              green = shade
              blue = shade * 0.93
            }
            if (methane) {
              green *= 0.79
              blue *= 0.62
            }
          }
        }
        if (layer === 'cloud' || layer === 'upper') {
          const low =
            layer === 'upper' ? 0 : w.cover * clamp(0.69 + 0.2 * w.tower + 0.36 * w.detail) * (gas ? 0.61 : 1)
          const high = (field.upper?.sample(x, y, z) ?? 0) * clamp(0.72 + 0.28 * w.detail)
          const a = (opacity[k] = low + (1 - low) * high)
          const relief = a - (opacity[k - n - 1] || 0)
          const cloudLight = (0.56 + 0.44 * sun) * (0.96 + 0.36 * relief)
          const shadow = 1 - 0.46 * (opacity[k - 2 * n - 2] || 0)
          red = mix(red * shadow * sun, 240 * cloudLight, a)
          green = mix(green * shadow * sun, (methane ? 215 : 246) * cloudLight, a)
          blue = mix(blue * shadow * sun, (methane ? 175 : 253) * cloudLight, a)
        } else {
          red *= sun
          green *= sun
          blue *= sun
        }
        red += limb * (methane ? 139 : 63)
        green += limb * 110
        blue += limb * (methane ? 56 : 164)
      }
      pixels[p] = red
      pixels[p + 1] = green
      pixels[p + 2] = blue
      pixels[p + 3] = 255
    }
  return pixels
}
