import { clamp, surface, litter } from './surface.js'
import { variation, vary } from './octaves.js'
import { fall } from './litter.js'
import { groundField } from './ground.js'
import { wavelet } from './wavelet.js'

export const defaults = { ...variation, warp: 0, drift: 0, fine: 100, medium: 100, relief: 100 }
// The baker, inspector, renderer and ZIP writer use this same channel order.
export const channelInfo = {
  albedo: { label: 'Albedo', slot: 'map', space: 'sRGB' },
  normal: { label: 'Normal', slot: 'normalMap', space: 'linear' },
  roughness: { label: 'Roughness', slot: 'roughnessMap', space: 'linear' },
  height: { label: 'Height', slot: 'displacementMap', space: 'linear' },
  ao: { label: 'Occlusion', slot: 'aoMap', space: 'linear' },
}
export const channels = Object.keys(channelInfo)
export function displacementPerTile(recipe, relief = defaults.relief) {
  return (recipe.depth * relief) / 100
}

export function bake(recipe, seed, n, controls = defaults) {
  if (!Number.isInteger(n) || n < 64 || n > 1024 || n & (n - 1))
    throw Error('Expected a power of two from 64 to 1024')
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
    throw Error('Expected an unsigned 32-bit seed')
  const params = { ...defaults, ...controls }
  const f = fields(recipe, seed, n, params)
  if (recipe.edgeSeed !== undefined && recipe.edgeSeed !== seed) {
    const edge = fields(recipe, recipe.edgeSeed, n, params)
    // Preserve a full AO stencil around each edge, even after wavelet drift.
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const d = Math.min(x, y, n - 1 - x, n - 1 - y) / n
        const t = clamp((d - 1 / 32) * 10)
        if (t >= 1) continue
        const w = t * t * (3 - 2 * t)
        for (let k = 0; k < 5; k++) {
          const i = 5 * (x + n * y) + k
          f[i] = edge[i] + w * (f[i] - edge[i])
        }
      }
  }
  return finish(f, n, displacementPerTile(recipe, params.relief))
}
function fields(recipe, seed, n, params) {
  let f = new Float32Array(5 * n * n)
  const sample = recipe.mix ? groundField(recipe, seed) : surface(recipe, seed)
  const allowed = recipe.mix && recipe.litter?.length ? new Uint8Array(n * n) : null
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const land = sample((x + 0.5) / n, (y + 0.5) / n, f, 5 * (x + n * y))
      if (allowed) allowed[x + n * y] = land
    }
  if (recipe.litter?.length) {
    const paint = recipe.litterStyle || recipe.litter.some((l) => l.form) ? fall : litter
    paint(f, n, recipe, seed, allowed)
  }
  vary(f, n, seed, params)
  if (params.warp || params.drift || params.fine !== 100 || params.medium !== 100)
    f = wavelet(f, n, seed, params)
  return f
}
export function finish(f, n, depth) {
  const maps = Object.fromEntries(channels.map((k) => [k, new Uint8ClampedArray(n * n * 4)]))
  const { albedo, normal, roughness, height, ao } = maps
  const mask = n - 1
  const z = (x, y) => clamp(f[5 * ((y & mask) * n + (x & mask)) + 3])
  const scalar = (array, i, v) => {
    array[i] = array[i + 1] = array[i + 2] = 255 * v
    array[i + 3] = 255
  }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = 4 * (x + y * n),
        j = 5 * (x + y * n)
      albedo[i] = 255 * f[j]
      albedo[i + 1] = 255 * f[j + 1]
      albedo[i + 2] = 255 * f[j + 2]
      albedo[i + 3] = 255
      scalar(roughness, i, Math.max(0.045, f[j + 4]))
      const h = z(x, y)
      scalar(height, i, h)
      // Image rows run down. The positive tangent Y axis points up.
      const dx = (z(x - 1, y) - z(x + 1, y)) * n * depth * 0.5
      const dy = (z(x, y + 1) - z(x, y - 1)) * n * depth * 0.5
      const r = 127.5 / Math.sqrt(1 + dx * dx + dy * dy)
      normal[i] = 127.5 + dx * r
      normal[i + 1] = 127.5 + dy * r
      normal[i + 2] = 127.5 + r
      normal[i + 3] = 255
      // Positive local concavity across pairs of opposite directions avoids
      // adding directional shadows or darkening an inclined plane.
      let occ = 0
      for (let d = 1; d <= n / 32; d *= 2) {
        const curve = (z(x - d, y) + z(x + d, y) + z(x, y - d) + z(x, y + d)) * 0.25 - h
        occ += (Math.max(0, curve) * n * depth) / d
      }
      scalar(ao, i, 1 / (1 + 1.25 * occ))
    }
  return maps
}
