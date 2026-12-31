import { clamp } from './volume.js'

// Short characteristics on a regular grid. Interpolate the incoming solar
// optical depth at the previous X or Y plane, whichever is crossed first.
export function light(v, sun = v.params.sun) {
  const { n, sigma, step } = v
  const r = (sun * Math.PI) / 180
  const ux = -Math.cos(r) / step[0],
    uy = Math.sin(r) / step[1]
  const ds = 1 / Math.max(-ux, uy)
  const sx = ux * ds,
    sy = uy * ds
  const tau = new Float32Array(n ** 3),
    scatter = new Float32Array(n ** 3)
  const overhead = new Float32Array(n * n)
  for (let z = 0; z < n; z++)
    for (let y = n - 1; y >= 0; y--)
      for (let x = 0; x < n; x++) {
        const i = x + n * (y + n * z)
        let prev = 0
        if (x > 0 && y < n - 1)
          prev =
            sy > 0.999999
              ? (1 + sx) * tau[i + n] - sx * tau[i + n - 1]
              : (1 - sy) * tau[i - 1] + sy * tau[i + n - 1]
        tau[i] = prev + sigma[i] * ds
        const sky = overhead[x + n * z]
        overhead[x + n * z] += sigma[i] * step[1]
        // Five broadening terms inspired by Wrenninge et al. (2013).
        // The first term represents the direct beam. Sky fill comes from above.
        const t = prev + sigma[i] * ds * 0.5
        scatter[i] =
          0.095 +
          (0.14 * y) / n +
          0.18 * Math.exp(-0.11 * sky) +
          0.29 * Math.exp(-t) +
          0.21 * Math.exp(-0.32 * t) +
          0.14 * Math.exp(-0.1024 * t) +
          0.1 * Math.exp(-0.032768 * t) +
          0.07 * Math.exp(-0.010486 * t)
      }
  for (let i = 0; i < tau.length; i++) tau[i] = Math.max(0, tau[i] - 0.5 * sigma[i] * ds)
  const flux = (v.params.flux / 1000) * 2 ** v.params.exposure
  // Exposure compensation with a soft shoulder. Flux never changes the density.
  return { scatter, tau, warmth: Math.exp(-sun / 15), sun, flux }
}

// Section in X, Y with a fixed Z index. Color shows the modeled
// internal illumination. Alpha shows extinction across a 100 m path.
export function slice(v, lighting, z) {
  const { n, extent } = v
  const pixels = new Uint8ClampedArray(n * n * 4)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = x + n * (y + n * z),
        j = 4 * (x + n * (n - 1 - y))
      const s = lighting.scatter[i] * lighting.flux
      pixels[j] = 255 * clamp(1.3 * s)
      pixels[j + 1] = 255 * clamp(s)
      pixels[j + 2] = 255 * clamp(0.7 * s)
      pixels[j + 3] = 255 * -Math.expm1(-v.sigma[i] * 100)
    }
  return { pixels, ratio: extent[0] / extent[1] }
}

export function transmissionError(v, a, b) {
  let sum = 0,
    weight = 0
  for (let i = 0; i < v.sigma.length; i++) {
    const w = v.sigma[i]
    if (w > 0) {
      sum += w * Math.abs(Math.exp(-a.tau[i]) - Math.exp(-b.tau[i]))
      weight += w
    }
  }
  return weight ? sum / weight : 0
}
export function camera(v, yaw = 0.18, pitch = 0.21, zoom = 1, commonSpan = 0) {
  const {
    extent: [w, h, d],
    origin,
  } = v
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    a = Math.cos(pitch),
    b = Math.sin(pitch)
  const back = [s * a, b, c * a],
    right = [c, 0, -s],
    up = [-s * b, a, -c * b]
  const target = origin.map((o, i) => o + v.extent[i] / 2)
  const span = commonSpan || Math.max(w, h, d * 0.94)
  const fov = (32 * Math.PI) / 180
  const distance = (0.52 * span) / Math.tan(fov / 2)
  const eye = target.map((p, i) => p + distance * back[i])
  return {
    right,
    up,
    back,
    eye,
    distance,
    fov: 2 * Math.atan(Math.tan(fov / 2) / zoom),
    matrix: [0, 1, 2].map((i) => [right[i], up[i], back[i], eye[i]]).concat([[0, 0, 0, 1]]),
  }
}

export function interpolate(arr, i, n, a, b, c) {
  const j = i + n * n
  return (
    (1 - c) *
      ((1 - b) * ((1 - a) * arr[i] + a * arr[i + 1]) + b * ((1 - a) * arr[i + n] + a * arr[i + n + 1])) +
    c * ((1 - b) * ((1 - a) * arr[j] + a * arr[j + 1]) + b * ((1 - a) * arr[j + n] + a * arr[j + n + 1]))
  )
}
const srgb = (x) => 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055)
// Integrate Beer-Lambert transmission with trilinear interpolation in a
// pinhole camera. RGBA is straight-alpha sRGB. Background is left transparent.
export function render(v, lighting, cam, w, h = w, quality = 1) {
  const rgba = new Uint8ClampedArray(4 * w * h)
  if (!v.state.depth) return rgba
  const { n, sigma, step, origin } = v
  const { right, up, back, eye, fov } = cam
  const { scatter, warmth, flux, sun } = lighting
  const angle = (sun * Math.PI) / 180,
    sx = -Math.cos(angle),
    sy = Math.sin(angle)
  const [ex, ey, ez] = eye.map((e, i) => (e - origin[i]) / step[i] - 0.5)
  const focal = (cam.ortho || 2 * Math.tan(fov / 2)) / Math.min(w, h)
  const end = n - 1.00001
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const px = (i + 0.5 - w / 2) * focal,
        py = (h / 2 - j - 0.5) * focal
      const ox = ex + (cam.ortho ? (right[0] * px + up[0] * py) / step[0] : 0)
      const oy = ey + (cam.ortho ? (right[1] * px + up[1] * py) / step[1] : 0)
      const oz = ez + (cam.ortho ? (right[2] * px + up[2] * py) / step[2] : 0)
      const u = cam.ortho ? 0 : px,
        q = cam.ortho ? 0 : py
      const dx = (right[0] * u + up[0] * q - back[0]) / step[0] || 1e-16
      const dy = (right[1] * u + up[1] * q - back[1]) / step[1] || 1e-16
      const dz = (right[2] * u + up[2] * q - back[2]) / step[2] || 1e-16
      const near = Math.max(
        0,
        (dx > 0 ? -ox : end - ox) / dx,
        (dy > 0 ? -oy : end - oy) / dy,
        (dz > 0 ? -oz : end - oz) / dz,
      )
      const far = Math.min(
        (dx > 0 ? end - ox : -ox) / dx,
        (dy > 0 ? end - oy : -oy) / dy,
        (dz > 0 ? end - oz : -oz) / dz,
      )
      if (far <= near) continue
      const count = Math.ceil((far - near) * Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) * quality)
      const dt = (far - near) / count,
        ds = dt * Math.sqrt(1 + u * u + q * q)
      let trans = 1,
        sum = 0
      for (let j = 0; j < count && trans > 0.002; j++) {
        const t = near + dt * (j + 0.5),
          x = ox + t * dx,
          y = oy + t * dy,
          z = oz + t * dz
        const a = x | 0,
          b = y | 0,
          c = z | 0,
          k = a + n * (b + n * c)
        const density = interpolate(sigma, k, n, x - a, y - b, z - c)
        if (density <= 0) continue
        const alpha = -Math.expm1(-density * ds)
        sum += trans * alpha * interpolate(scatter, k, n, x - a, y - b, z - c)
        trans *= 1 - alpha
      }
      // Like the color integral, the depth estimate stops at opaque rays.
      if (cam.tau) cam.tau[i + w * j] = -Math.log(Math.max(trans, 1e-30))
      if (trans > 0.999999) continue
      // Bounded Henyey-Greenstein lobe mixed with diffuse illumination.
      const mu = (sx * dx * step[0] + sy * dy * step[1]) / Math.sqrt(1 + u * u + q * q)
      const phase = 0.94 + 0.06 * Math.min(7, 0.5775 / (1.4225 - 1.3 * mu) ** 1.5)
      const k = 4 * (i + w * j),
        radiance = (sum / (1 - trans)) * flux * phase
      const brightness = (1.25 * radiance) / (1 + 0.25 * radiance),
        shade = clamp(1 - brightness)
      rgba[k] = srgb(brightness * (1 - 0.37 * shade + 0.12 * warmth))
      rgba[k + 1] = srgb(brightness * (1 - 0.17 * shade - 0.43 * warmth))
      rgba[k + 2] = srgb(brightness * (1 + 0.28 * shade - 0.73 * warmth))
      rgba[k + 3] = 255 * (1 - trans)
    }
  return rgba
}
export function error(a, b) {
  let sum = 0,
    mask = 0
  for (let i = 0; i < a.length; i += 4) {
    if (a[i + 3] || b[i + 3]) mask++
    sum += Math.abs(a[i + 3] - b[i + 3]) / 255
  }
  return sum / Math.max(mask, 1)
}
