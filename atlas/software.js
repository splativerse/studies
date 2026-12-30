import { visible } from './foreground.js'
import { stride, illuminate } from './field.js'
// For software GL, avoid submitting thousands of small instanced quads during motion.
// Scan the projected ellipse one row at a time using its conditional normal.
const falloff = Float32Array.from({ length: 2790 }, (_, i) => Math.exp(-i / 512))
const tone = Uint8Array.from({ length: 16384 }, (_, i) => Math.round(255 * (1 - Math.exp(-i / 2048)) ** 0.65))
const cache = new WeakMap()
export function backdrop(field) {
  if (!cache.has(field)) {
    const canvas = document.createElement('canvas')
    const side = 640
    const draw = softwareRenderer(canvas, side)
    draw(
      field.background,
      { mode: 0, pitch: 0, yaw: 0, slice: 2, zoom: 1, exposure: 1, power: 1, opacity: 1 },
      side,
    )
    cache.set(field, canvas.getContext('2d').getImageData(0, 0, side, side))
  }
  return cache.get(field)
}
export function softwareRenderer(canvas, fixed = 0) {
  const ctx = canvas.getContext('2d', { alpha: false })
  let image, light, colors, key, data, extinction
  return (field, p, height = 270) => {
    const a = field.rows
    const h = Math.round(Math.min(height, fixed || canvas.clientHeight)),
      w = fixed || Math.round((h * canvas.clientWidth) / canvas.clientHeight)
    if (!image || w !== canvas.width || h !== canvas.height) {
      canvas.width = w
      canvas.height = h
      image = ctx.createImageData(w, h)
      light = new Float32Array(w * h * 3)
      extinction = new Float32Array(w * h)
    }
    const state = [p.power, p.opacity, p.mode, p.solo].join(',')
    if (data !== a || state !== key) {
      colors = new Float32Array(a.length)
      for (let j = 0; j < a.length; j += stride) {
        const c =
          p.mode === 1
            ? a[j + 13] === 2
              ? [0, 0, 0]
              : [0.43, 0.78, 1]
            : p.mode === 2
              ? a[j + 13]
                ? [1, 0.55, 0.18]
                : [0.2, 0.7, 0.94]
              : illuminate(field, j, p)
        colors.set(c, j)
      }
      key = state
      data = a
    }
    light.fill(0)
    const dust = field.populations && p.mode === 0 && p.layer !== 'dust'
    if (dust) extinction.fill(0)
    const ca = Math.cos(p.yaw),
      sa = Math.sin(p.yaw),
      cb = Math.cos(p.pitch),
      sb = Math.sin(p.pitch)
    const scale = Math.min(w, h) * 0.49 * p.zoom,
      s2 = scale * scale
    const x1 = ca,
      x3 = sa,
      y1 = -sa * sb,
      y2 = -cb,
      y3 = ca * sb
    for (let j = 0; j < a.length; j += stride) {
      const X = a[j],
        Y = a[j + 1],
        Z = a[j + 2]
      const depth = -sa * cb * X + sb * Y + ca * cb * Z
      if (p.slice < 1.99 && Math.abs(depth) > p.slice) continue
      const visibility = visible(X, Y, Z, depth, a[j + 13], p.bodyRadius)
      if (!visibility) continue
      const x = w / 2 + (x1 * X + x3 * Z) * scale,
        y = h / 2 + (y1 * X + y2 * Y + y3 * Z) * scale
      const xx = a[j + 3],
        xy = a[j + 4],
        xz = a[j + 5],
        yy = a[j + 6],
        yz = a[j + 7],
        zz = a[j + 8]
      const Vx = s2 * (x1 * x1 * xx + 2 * x1 * x3 * xz + x3 * x3 * zz) + 0.38
      const C = s2 * (x1 * (y1 * xx + y2 * xy + y3 * xz) + x3 * (y1 * xz + y2 * yz + y3 * zz))
      const Vy =
        s2 * (y1 * y1 * xx + y2 * y2 * yy + y3 * y3 * zz + 2 * (y1 * y2 * xy + y1 * y3 * xz + y2 * y3 * yz)) +
        0.38
      const slope = C / Vy,
        varX = Vx - C * slope,
        inv = 256 / varX
      const gain = (visibility * p.exposure * a[j + 9] * s2) / (6.2831853 * Math.sqrt(varX * Vy))
      let red = colors[j] * gain,
        green = colors[j + 1] * gain,
        blue = colors[j + 2] * gain
      if (p.mode === 2) {
        red = Math.min(0.3, red + 0.065)
        green = Math.min(0.3, green + 0.065)
        blue = Math.min(0.3, blue + 0.065)
      }
      const absorbing = dust && a[j + 13] === 3
      const tau = (gain * (p.dust ?? 1)) / p.exposure
      const r = 3.3 * Math.sqrt(Vy)
      const end = Math.min(h, Math.ceil(y + r - 0.5))
      for (let row = Math.max(0, Math.ceil(y - r - 0.5)); row < end; row++) {
        const dy = row + 0.5 - y,
          base = (dy * dy) / Vy
        const mid = x + slope * dy - 0.5,
          dx = Math.sqrt((10.89 - base) * varX)
        const to = Math.min(w, Math.ceil(mid + dx))
        for (let col = Math.max(0, Math.ceil(mid - dx)); col < to; col++) {
          const rr = (col - mid) * (col - mid) * inv + base * 256
          const value = p.mode === 2 ? (Math.abs(rr - 1024) < 108 ? 1 : 0) : falloff[rr | 0]
          if (absorbing) {
            extinction[row * w + col] += value * tau
            continue
          }
          const ix = (row * w + col) * 3
          light[ix] += red * value
          light[ix + 1] += green * value
          light[ix + 2] += blue * value
        }
      }
    }
    const pixels = image.data
    const dark = p.dark && p.mode === 0
    const bg = dark ? backdrop(field) : null
    const bscale = dark ? bg.width / (Math.min(w, h) * 3 * p.zoom) : 0
    for (let i = 0, j = 0; i < pixels.length; i += 4, j += 3) {
      if (dust && extinction[i / 4] > 0) {
        const t = extinction[i / 4]
        for (let k = 0; k < 3; k++) {
          const depth = t * (p.mono ? 1 : [0.55, 1, 1.6][k])
          light[j + k] *= -Math.expm1(-depth) / depth
        }
      }
      if (dark) {
        const k = i / 4
        const tx = Math.min(
          bg.width - 1,
          Math.max(0, Math.floor(bg.width / 2 + ((k % w) + 0.5 - w / 2) * bscale)),
        )
        const ty = Math.min(
          bg.height - 1,
          Math.max(0, Math.floor(bg.height / 2 + (Math.floor(k / w) + 0.5 - h / 2) * bscale)),
        )
        const a = 4 * (ty * bg.width + tx)
        for (let ch = 0; ch < 3; ch++)
          pixels[i + ch] = [5, 7, 14][ch] + p.backlight * bg.data[a + ch] * Math.exp(-3 * light[j + ch])
      } else {
        pixels[i] = 5 + tone[Math.min(16383, light[j] * 2048) | 0]
        pixels[i + 1] = 7 + tone[Math.min(16383, light[j + 1] * 2048) | 0]
        pixels[i + 2] = 14 + tone[Math.min(16383, light[j + 2] * 2048) | 0]
      }
      pixels[i + 3] = 255
    }
    ctx.putImageData(image, 0, 0)
  }
}
