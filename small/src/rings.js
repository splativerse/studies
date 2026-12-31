import { stride, tau } from '../../atlas/field.js'
import { noiseField, clamp } from '../../atlas/paint.js'
import { ringFrame } from './bands.js'
import { modulation } from './model.js'

// Sample the 1D Gaussian out to 3.6 sigma. The squared-distance table
// avoids a transcendental per pixel on wide dust layers.
const falloff = Float32Array.from({ length: 7 * 1024 }, (_, i) => Math.exp(-i / 1024))

const sun = [-0.8, Math.sqrt(1 - 0.8 ** 2 - 0.48 ** 2), 0.48]
function illumination(x, y, z) {
  const dot = sun[0] * x + sun[1] * y + sun[2] * z
  return dot < 0 ? 0.045 + 0.955 * clamp((x * x + y * y + z * z - dot * dot - 0.94) / 0.12) : 1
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
      y = rows[j + 1],
      z = rows[j + 2],
      behind = y * sin + z * cos < 0,
      cx = w / 2 + x * scale,
      cy = h / 2 + (z * sin - y * cos) * scale
    // 0.31 px² keeps a nearly edge-on sheet sampled between pixel centres.
    const yy =
      scale ** 2 * (sin ** 2 * rows[j + 8] + cos ** 2 * rows[j + 6] - 2 * sin * cos * rows[j + 7]) + 0.31
    const slope = (scale ** 2 * (sin * rows[j + 5] - cos * rows[j + 4])) / yy
    const xx = scale ** 2 * rows[j + 3] + 0.31 - slope * slope * yy
    const peak = (rows[j + 9] * scale ** 2) / (tau * Math.sqrt(xx * yy))
    const rx = 3.6 * Math.sqrt(xx),
      ry = 3.6 * Math.sqrt(yy)
    // Light travels down from the upper left. Shadow is a preview only.
    const gain = rows[j + 10] * (host ? illumination(x, y, z) : 1)
    const exponent = 512 / xx
    for (let v = Math.max(0, Math.ceil(cy - ry)); v <= Math.min(h - 1, cy + ry); v++) {
      const dy = v - cy,
        mid = cx + dy * slope,
        step = peak * Math.exp((-0.5 * dy * dy) / yy)
      for (let u = Math.max(0, Math.ceil(mid - rx)); u <= Math.min(w - 1, mid + rx); u++) {
        if (host && behind && (u - w / 2) ** 2 + (v - h / 2) ** 2 < scale ** 2) continue
        const weight = step * falloff[Math.round((u - mid) ** 2 * exponent)]
        const k = v * w + u
        depth[k] += weight
        light[k] += gain * weight
      }
    }
  }
  return { depth, light }
}

function thinDisk(bands, p, w, h, scale, sin, cos, frame) {
  const depth = new Float32Array(w * h),
    light = new Float32Array(w * h)
  const [nx, ny, nz] = frame.normal
  const denominator = ny * sin + nz * cos
  // Exactly edge-on, a zero-thickness sheet has zero projected area.
  if (Math.abs(denominator) < 1e-9) return { depth, light }
  for (let v = 0; v < h; v++) {
    const down = (v - h / 2) / scale
    for (let u = 0; u < w; u++) {
      const x = (u - w / 2) / scale
      const forward = -(nx * x + (nz * sin - ny * cos) * down) / denominator
      if (forward < 0 && x * x + down * down < 1) continue
      const y = sin * forward - cos * down,
        z = cos * forward + sin * down
      const b = bands[Math.floor((Math.sqrt(x * x + y * y + z * z) - p.inner) / bands[0].dr)]
      if (!b) continue
      const localX = x * frame.x[0] + y * frame.x[1] + z * frame.x[2]
      const localZ = x * frame.z[0] + y * frame.z[1] + z * frame.z[2]
      const i = v * w + u
      depth[i] = (b.depth * modulation(p, Math.atan2(localZ, localX) - b.phase, b)) / Math.abs(denominator)
      light[i] = b.rgb[0] * depth[i] * illumination(x, y, z)
    }
  }
  return { depth, light }
}

function globe(ctx, seed, scale, sin, cos, p, bands, normal) {
  const incidence = sun[0] * normal[0] + sun[1] * normal[1] + sun[2] * normal[2]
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
      let lit = Math.max(0, sun[0] * x + sun[1] * lat + sun[2] * z)
      const distance = x * normal[0] + lat * normal[1] + z * normal[2]
      if (distance * incidence < 0) {
        const t = -distance / incidence
        const r = Math.hypot(x + sun[0] * t, lat + sun[1] * t, z + sun[2] * t)
        const b = bands[Math.floor((r - p.inner) / bands[0].dr)]
        if (b) lit *= Math.exp(-b.depth / Math.abs(incidence))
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

export function drawRings(ctx, seed, p, bands, rows, reference, moons = []) {
  const { width: w, height: h } = ctx.canvas
  const a = (p.opening * Math.PI) / 180,
    sin = Math.sin(a),
    cos = Math.cos(a)
  const frame = ringFrame(p)
  const [nx, ny, nz] = frame.normal
  const edge = p.inner + p.width
  const extent = (component) =>
    Math.max(1, edge * Math.sqrt(Math.max(0, 1 - component ** 2)) + 3 * p.thickness * Math.abs(component))
  const scale = Math.min((0.45 * w) / extent(nx), (0.445 * h) / extent(nz * sin - ny * cos))
  globe(ctx, seed, scale, sin, cos, p, bands, frame.normal)
  // Very broad kernels cover many pixels. Limit the preview sampling cost
  // without changing the exported covariance or the full-resolution reference.
  const spread = scale * p.thickness * Math.hypot(nx, nz * sin - ny * cos)
  const step = reference ? 1 : spread > 28 ? 4 : spread > 11 ? 2 : 1
  const { depth, light } = reference
    ? thinDisk(bands, p, w, h, scale, sin, cos, frame)
    : project(rows, w / step, h / step, scale / step, sin, cos)
  const layer = step === 1 ? ctx : new OffscreenCanvas(w / step, h / step).getContext('2d')
  const photo = layer.getImageData(0, 0, w / step, h / step),
    data = photo.data
  const color = bands[0].rgb.map((v) => Math.sqrt(v / bands[0].rgb[0]))
  for (let k = 0; k < depth.length; k++) {
    if (!depth[k]) continue
    const opacity = -Math.expm1(-depth[k])
    const brightness = 250 * Math.sqrt(light[k] / depth[k])
    if (step > 1) data[4 * k + 3] = 255 * opacity
    for (let j = 0; j < 3; j++) {
      const i = 4 * k + j
      data[i] += (step === 1 ? opacity : 1) * (color[j] * brightness - data[i])
    }
  }
  layer.putImageData(photo, 0, 0)
  if (step > 1) ctx.drawImage(layer.canvas, (1 - step) / 2, (1 - step) / 2, w, h)
  // The physical disc can be subpixel. Keep its locator separate.
  for (const moon of moons) {
    const x = moon.x * scale,
      y = (moon.z * sin - moon.y * cos) * scale
    if (moon.z * cos + moon.y * sin < 0 && x * x + y * y < scale ** 2) continue
    const cx = w / 2 + x,
      cy = h / 2 + y,
      rad = moon.radius * scale
    const fill = ctx.createRadialGradient(cx - 0.38 * rad, cy - 0.4 * rad, 0, cx, cy, rad)
    fill.addColorStop(0, '#fffaed')
    fill.addColorStop(0.55, '#b7aa96')
    fill.addColorStop(1, '#423d41')
    ctx.beginPath()
    ctx.arc(cx, cy, rad, 0, tau)
    ctx.fillStyle = fill
    ctx.fill()
    ctx.beginPath()
    ctx.arc(cx, cy, Math.max(rad + 4, 7), 0, tau)
    ctx.strokeStyle = '#07121cbd'
    ctx.lineWidth = 3.6
    ctx.stroke()
    ctx.strokeStyle = '#75e9da'
    ctx.lineWidth = 1.65
    ctx.stroke()
  }
}
