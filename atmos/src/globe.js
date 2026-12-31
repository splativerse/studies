import { weather } from './weather.js'
import { clamp } from './volume.js'

// Orthographic view from longitude lon, with +Y north.
export function globe(field, n, lon = 0, layer = 'cloud') {
  const { at } = weather(field)
  const pixels = new Uint8ClampedArray(n * n * 4)
  const cloud = new Float32Array(n * n),
    light = new Float32Array(n * n)
  const c = Math.cos(lon),
    s = Math.sin(lon),
    w = {}
  const air = field.settings.pressure > 0
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const k = j * n + i,
        p = k * 4
      const u = (2 * i + 1 - n) / (0.946 * n),
        y = (n - 2 * j - 1) / (0.946 * n)
      const radius = u * u + y * y
      const halo = air ? Math.exp(-Math.abs(radius - 1) * 47) : 0
      pixels[p] = 6 + halo * 27
      pixels[p + 1] = 14 + halo * 72
      pixels[p + 2] = 25 + halo * 119
      pixels[p + 3] = 255
      if (radius > 1) continue
      const z = Math.sqrt(1 - radius)
      const x = c * z - s * u,
        a = c * u + s * z
      const sun = 0.23 + 0.77 * clamp(-0.56 * u + 0.39 * y + 0.74 * z)
      light[k] = sun
      const limb = air ? (1 - z) ** 3 : 0
      pixels[p] = 11 * sun + limb * 64
      pixels[p + 1] = 42 * sun + limb * 119
      pixels[p + 2] = 69 * sun + limb * 158
      if (!air) continue
      at(x, y, a, w)
      if (layer === 'cloud') cloud[k] = w.cover * clamp(0.79 + 0.15 * w.tower + 0.29 * w.detail)
      if (layer === 'front') {
        pixels[p] = 24 + w.front * 225
        pixels[p + 1] = 42 + (125 * w.lift) / 3 + 60 * w.front
        pixels[p + 2] = 57 + 104 * clamp(w.rh / 95)
      }
      if (layer === 'kind') {
        pixels[p] += w.cover * (38 + 208 * w.tower)
        pixels[p + 1] += w.cover * (152 - 40 * w.tower)
        pixels[p + 2] += w.cover * (139 - 117 * w.tower)
      }
    }
  if (layer === 'cloud')
    for (let k = 2 * n + 2; k < n * n; k++) {
      if (!light[k]) continue
      const a = cloud[k],
        relief = a - cloud[k - n - 1]
      const shadow = cloud[k - 2 * n - 2]
      const l = (0.52 + 0.48 * light[k]) * (0.93 + 0.34 * relief)
      for (let j = 0; j < 3; j++) {
        const p = k * 4 + j
        pixels[p] = pixels[p] * (1 - 0.45 * shadow) * (1 - a) + a * (237 + j * 9) * l
      }
    }
  return pixels
}
