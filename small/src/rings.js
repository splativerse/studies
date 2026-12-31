import { stride, tau } from '../../atlas/field.js'
import { noiseField, clamp } from '../../atlas/paint.js'
import { modulation } from './model.js'

// Sample the 1D Gaussian out to 3.6 sigma. The squared-distance table
// avoids a transcendental per pixel on wide dust layers.
const falloff = Float32Array.from({ length: 7 * 1024 }, (_, i) => Math.exp(-i / 1024))

function illumination(x, z) {
  const dot = -0.8 * x + 0.48 * z
  return dot < 0 ? 0.045 + 0.955 * clamp((x * x + z * z - dot * dot - 0.94) / 0.12) : 1
}

// Project the full covariance orthographically. Scan along the conditional
// horizontal Gaussian to keep thin diagonal splats cheap. Accumulate optical
// depth before compositing, with a subpixel reconstruction footprint.
export function project(rows, w, h, scale, sin, cos, host = true) {
  const depth = new Float32Array(w * h),
    light = new Float32Array(w * h)
  for (let j = 0; j < rows.length; j += stride) {
    if (!rows[j + 9]) continue
    const x = rows[j],
      z = rows[j + 2],
      cx = w / 2 + x * scale,
      cy = h / 2 + z * sin * scale
    // 0.31 px² keeps a nearly edge-on sheet sampled between pixel centres.
    const yy = scale ** 2 * (sin ** 2 * rows[j + 8] + cos ** 2 * rows[j + 6]) + 0.31
    const slope = (scale ** 2 * sin * rows[j + 5]) / yy
    const xx = scale ** 2 * rows[j + 3] + 0.31 - slope * slope * yy
    const peak = (rows[j + 9] * scale ** 2) / (tau * Math.sqrt(xx * yy))
    const rx = 3.6 * Math.sqrt(xx),
      ry = 3.6 * Math.sqrt(yy)
    // Light travels down from the upper left. Shadow is a preview only.
    const gain = rows[j + 10] * (host ? illumination(x, z) : 1)
    const exponent = 512 / xx
    for (let v = Math.max(0, Math.ceil(cy - ry)); v <= Math.min(h - 1, cy + ry); v++) {
      const dy = v - cy,
        mid = cx + dy * slope,
        step = peak * Math.exp((-0.5 * dy * dy) / yy)
      for (let u = Math.max(0, Math.ceil(mid - rx)); u <= Math.min(w - 1, mid + rx); u++) {
        if (host && z < 0 && (u - w / 2) ** 2 + (v - h / 2) ** 2 < scale ** 2) continue
        const weight = step * falloff[Math.round((u - mid) ** 2 * exponent)]
        const k = v * w + u
        depth[k] += weight
        light[k] += gain * weight
      }
    }
  }
  return { depth, light }
}

function thinDisk(bands, p, w, h, scale, sin) {
  const depth = new Float32Array(w * h),
    light = new Float32Array(w * h)
  for (let v = 0; v < h; v++) {
    const z = (v - h / 2) / (scale * sin)
    for (let u = 0; u < w; u++) {
      const x = (u - w / 2) / scale
      if (z < 0 && x * x + (sin * z) ** 2 < 1) continue
      const b = bands[Math.floor((Math.hypot(x, z) - p.inner) / bands[0].dr)]
      if (!b) continue
      const gain = illumination(x, z)
      const i = v * w + u
      depth[i] = (b.depth * modulation(p, Math.atan2(z, x) - b.phase)) / sin
      light[i] = b.rgb[0] * depth[i] * gain
    }
  }
  return { depth, light }
}

function globe(ctx, seed, scale, sin, cos, p, bands) {
  const n = noiseField(seed),
    size = Math.ceil(scale)
  const left = ctx.canvas.width / 2 - size,
    top = ctx.canvas.height / 2 - size
  const pixels = ctx.getImageData(left, top, 2 * size, 2 * size),
    data = pixels.data
  for (let v = 0; v < 2 * size; v++) {
    const y = (v - size) / scale
    for (let u = 0; u < 2 * size; u++) {
      const x = (u - size) / scale,
        d = 1 - x * x - y * y
      if (d <= 0) continue
      const forward = Math.sqrt(d),
        lat = sin * forward - cos * y,
        z = cos * forward + sin * y
      const bandsY = lat + 0.019 * n(x * 4, lat * 11, z * 4) + 0.006 * n(x * 18, lat * 55, z * 18)
      const t = clamp(
        0.55 +
          0.35 * n(9 * bandsY, 2) +
          0.31 * n(bandsY * 34, 9) +
          0.09 * n(bandsY * 164, 5) +
          0.045 * n(446 * bandsY, 1),
      )
      const height = Math.sqrt(1 - 0.8 ** 2 - 0.48 ** 2)
      let lit = Math.max(0, -0.8 * x + height * lat + 0.48 * z)
      if (lat < 0) {
        const r = Math.hypot(x + (0.8 * lat) / height, z - (0.48 * lat) / height)
        const b = bands[Math.floor((r - p.inner) / bands[0].dr)]
        if (b) lit *= Math.exp(-b.depth / height)
      }
      const intensity = 0.079 + 0.94 * Math.sqrt(lit),
        k = (v * 2 * size + u) * 4
      data[k] = (153 + 102 * t) * intensity
      data[k + 1] = (116 + 129 * t) * intensity
      data[k + 2] = (93 + 136 * t) * intensity + 8
    }
  }
  ctx.putImageData(pixels, left, top)
}

export function drawRings(ctx, seed, p, bands, rows, reference) {
  const { width: w, height: h } = ctx.canvas
  const a = (p.opening * Math.PI) / 180,
    sin = Math.sin(a),
    cos = Math.cos(a)
  const edge = p.inner + p.width
  const scale = Math.min((0.45 * w) / edge, (0.445 * h) / Math.max(1, edge * sin + 3 * p.thickness))
  globe(ctx, seed, scale, sin, cos, p, bands)
  const { depth, light } = reference
    ? thinDisk(bands, p, w, h, scale, sin)
    : project(rows, w, h, scale, sin, cos)
  const photo = ctx.getImageData(0, 0, w, h),
    data = photo.data
  const color = bands[0].rgb.map((v) => Math.sqrt(v / bands[0].rgb[0]))
  for (let k = 0; k < depth.length; k++) {
    if (!depth[k]) continue
    const opacity = -Math.expm1(-depth[k])
    const brightness = 250 * Math.sqrt(light[k] / depth[k])
    for (let j = 0; j < 3; j++) data[4 * k + j] += opacity * (color[j] * brightness - data[4 * k + j])
  }
  ctx.putImageData(photo, 0, 0)
}
