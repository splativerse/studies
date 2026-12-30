import { pressureFed } from './source.js'
import { clamp, stream } from './volume.js'
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js'

// X points away from the sun. Shear each slab of extinction onto the
// lower plane, integrating over the slanted optical path in metres.
const cache = new WeakMap()
export function volumeShadow(v, floor, sun) {
  const last = cache.get(v)
  if (last?.floor === floor && last.sun === sun) return last.sample
  const { origin, step, n, sigma } = v
  const angle = (sun * Math.PI) / 180
  const slope = 1 / Math.tan(angle)
  const dx = Math.max(step[0], step[1] * slope)
  const stride = Math.ceil((n * (step[0] + step[1] * slope)) / dx) + 3
  const tau = new Float32Array(n * stride)
  const x0 = origin[0] + (origin[1] - floor) * slope - dx
  const gain = ((step[1] / Math.sin(angle)) * step[0]) / dx
  for (let z = 0; z < n; z++)
    for (let y = 0; y < n; y++) {
      const offset = 1 + ((y + 0.5) * step[1] * slope) / dx
      for (let x = 0; x < n; x++) {
        const m = sigma[x + n * (y + n * z)] * gain
        if (!m) continue
        const u = offset + ((x + 0.5) * step[0]) / dx
        const k = Math.floor(u),
          i = k + stride * z
        tau[i] += m * (1 - u + k)
        tau[i + 1] += m * (u - k)
      }
    }
  const sample = (x, z) => lookup(tau, stride, n, (x - x0) / dx, (z - origin[2]) / step[2] - 0.5)
  cache.set(v, { sun, floor, sample })
  return sample
}
function lookup(tau, w, h, x, z) {
  if (x < 0 || x >= w - 1 || z < 0 || z >= h - 1) return 0
  const a = Math.floor(x),
    b = Math.floor(z),
    k = a + b * w
  x -= a
  z -= b
  return (1 - z) * ((1 - x) * tau[k] + x * tau[k + 1]) + z * ((1 - x) * tau[k + w] + x * tau[k + w + 1])
}

// Regional Gaussians have diagonal covariance. Project the Y variance
// onto X and preserve the slant integral of each kernel.
export function regionalShadow(scene, view, floor) {
  const n = 384,
    km = (2 * view.span) / n
  const x0 = view.cx - view.span,
    z0 = view.cz - view.span
  const angle = (scene.recipe.params.sun * Math.PI) / 180
  const tau = new Float32Array(n * n)
  for (const g of scene.parts) {
    const x = (g.x + (g.y - floor / 1000) / Math.tan(angle) - x0) / km,
      z = (g.z - z0) / km
    const a = Math.hypot(g.a, g.b / Math.tan(angle), km * 0.45) / km,
      b = Math.hypot(g.c / km, 0.45)
    const peak = (g.peak * g.a * g.c) / (Math.sin(angle) * a * b * km * km)
    const left = Math.max(0, Math.floor(x - 4 * a)),
      right = Math.min(n, Math.ceil(x + 4 * a))
    for (let j = Math.max(0, Math.floor(z - 4 * b)); j < Math.min(n, z + 4 * b); j++) {
      const row = peak * Math.exp(-0.5 * ((j - z) / b) ** 2)
      for (let i = left; i < right; i++) tau[i + n * j] += row * Math.exp(-0.5 * ((i - x) / a) ** 2)
    }
  }
  return (x, z) => lookup(tau, n, n, (x / 1000 - x0) / km, (z / 1000 - z0) / km)
}

// World-space preview only. An optically thick lower deck has a textured
// top but a single mean receiving altitude. Neither layer enters the fit.
export function receiver(p, seed, volume, scene, view) {
  const deck = pressureFed(p)
  const floor = deck ? -1200 : 0
  const shadow = volume ? volumeShadow(volume, floor, p.sun) : regionalShadow(scene, view, floor)
  const noise = new SimplexNoise({ random: stream(seed ^ 0x5f417e2d) })
  const N = noise.noise.bind(noise)
  const light = clamp(
    ((p.flux * 2 ** p.exposure * Math.sin((p.sun * Math.PI) / 180)) / 750) ** 0.38,
    0,
    1.2,
  )
  const tint = deck ? [196, 177, 158] : p.liquid === 'methane' ? [156, 111, 67] : [96, 129, 114]
  const albedo = deck ? 1 : 0.65 + 0.75 * Math.sqrt((p.albedo ?? 20) / 100)
  const scale = Math.max(2300, (scene?.span ?? 0) * 50)
  const rgb = [0, 0, 0]
  function sample(x, z) {
    const u = x / scale,
      v = z / scale
    const m = N(u, v)
    const texture = deck
      ? 0.89 +
        0.17 * N(0.19 * u, 0.85 * v + 0.07 * m) +
        0.14 * m +
        0.09 * N(2 * u, 4 * v + m) +
        0.06 * N(6 * u, 10 * v + m) +
        0.04 * N(16 * u, 27 * v) +
        0.04 * N(51 * u, 54 * v) +
        0.23 * (N(u + 0.16, v) - m)
      : 1 + 0.055 * m + 0.035 * N(3 * u, 3 * v) + 0.019 * N(14 * u, 14 * v)
    const beam = Math.exp(-shadow(x, z))
    const level = texture * light * albedo
    rgb[0] = tint[0] * level * (0.36 + 0.64 * beam)
    rgb[1] = tint[1] * level * (0.44 + 0.56 * beam)
    rgb[2] = tint[2] * level * (0.58 + 0.42 * beam)
    return rgb
  }
  return { floor, sample }
}

export function planeBackground(p, seed, view, w, h, aim, volume, scene) {
  const { floor, sample } = receiver(p, seed, volume, scene, view)
  const tilt = ((view.tilt || 0) * Math.PI) / 180
  const bg = new Uint8ClampedArray(w * h * 3)
  const span = view.span * 1000
  const sky = p.liquid === 'methane' ? [77, 49, 34] : [38, 72, 103]
  for (let j = 0; j < h; j++) {
    const dz = (((j + 0.5) / h - 0.5) * span - (aim - floor) * Math.sin(tilt)) / Math.cos(tilt)
    const fade = clamp(1.6 + (1.75 * dz) / span)
    for (let i = 0; i < w; i++) {
      const color = fade ? sample(view.cx * 1000 + ((i + 0.5) / w - 0.5) * span, view.cz * 1000 + dz) : sky
      for (let k = 0; k < 3; k++) bg[3 * (i + w * j) + k] = sky[k] + fade * (color[k] - sky[k])
    }
  }
  return bg
}

export function underlay(pixels, v, cam, n) {
  const { floor, sample } = receiver(v.params, v.seed, v)
  const { eye, back, right, up, fov } = cam
  if (eye[1] <= floor) return
  const step = (2 * Math.tan(fov / 2)) / n
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5 - n / 2) * step,
        q = (n / 2 - j - 0.5) * step
      const ray = (k) => right[k] * u + up[k] * q - back[k]
      const dy = ray(1)
      if (dy >= 0) continue
      const distance = (floor - eye[1]) / dy
      const rgb = sample(eye[0] + distance * ray(0), eye[2] + distance * ray(2))
      const k = 4 * (i + j * n),
        a = pixels[k + 3] / 255
      const b = (1 - a) * clamp(-dy * 6)
      if (a + b === 0) continue
      for (let c = 0; c < 3; c++) pixels[k + c] = (a * pixels[k + c] + b * rgb[c]) / (a + b)
      pixels[k + 3] = 255 * (a + b)
    }
}
