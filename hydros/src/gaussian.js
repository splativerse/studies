// The fit is a surface partition of unity. Coordinates and one-sigma
// radii are metres. The height and two slopes define a local tangent.
import { clamp, stream } from './model.js'
export const layout = [
  'x',
  'y',
  'z',
  'slopeX',
  'slopeZ',
  'cos',
  'sin',
  'sigmaAcross',
  'sigmaAlong',
  'weight',
  'foam',
  'ice',
]
const stride = layout.length
function sample(data, w, x, z) {
  const j = Math.floor(x),
    k = Math.floor(z),
    i = j + w * k
  const u = x - j,
    v = z - k
  return (data[i] * (1 - u) + data[i + 1] * u) * (1 - v) + (data[i + w] * (1 - u) + data[i + w + 1] * u) * v
}
export function fitSurface(frame, p, seed, count) {
  if (![384, 1024, 2304].includes(count)) throw Error('Invalid kernel budget')
  const { h, foam, ice, n } = frame,
    w = n + 1,
    dx = p.span / n
  const rows = new Float32Array(stride * count),
    step = p.span / Math.sqrt(count)
  // Low-discrepancy centers share the same phase across animation frames.
  const rand = stream(seed ^ 0x2bbe9af2),
    sx = rand(),
    sz = rand()
  for (let j = 0; j < count; j++) {
    const x = n * ((sx + j * 0.7548776662466927) % 1),
      z = n * ((sz + j * 0.5698402909980532) % 1)
    const d = Math.max(1, (step / dx) * 0.55)
    const a = Math.max(x - d, 0),
      b = Math.min(x + d, n - 0.00001),
      c = Math.max(z - d, 0),
      e = Math.min(z + d, n - 0.00001)
    const y = sample(h, w, x, z),
      L = sample(h, w, a, z),
      R = sample(h, w, b, z),
      B = sample(h, w, x, c),
      F = sample(h, w, x, e)
    const hx = (R - L) / ((b - a) * dx),
      hz = (F - B) / ((e - c) * dx)
    const curve = (Math.abs(y - L - hx * (x - a) * dx) + Math.abs(y - B - hz * (z - c) * dx)) / step
    const strength = clamp(6 * curve),
      steep = Math.hypot(hx, hz)
    const direction = Math.atan2(hz, hx)
    const stretch = 1 + clamp(steep * 5) * 0.86
    const size = step * (1.06 - 0.4 * strength)
    const across = size / Math.sqrt(stretch),
      along = size * Math.sqrt(stretch)
    rows.set(
      [
        (x / n - 0.5) * p.span,
        y,
        (z / n - 0.5) * p.span,
        hx,
        hz,
        Math.cos(direction),
        Math.sin(direction),
        across,
        along,
        1 + 2 * strength,
        sample(foam, w, x, z),
        ice ? sample(ice, w, x, z) : 0,
      ],
      stride * j,
    )
  }
  return rows
}
// Evaluate each truncated ellipse only over its bounding rectangle.
// Accumulate tangents before division, so one continuous surface is lit.
export function reconstruct(rows, span, n = 64) {
  const w = n + 1,
    size = w * w
  const h = new Float32Array(size),
    foam = new Float32Array(size),
    ice = new Float32Array(size),
    weight = new Float32Array(size)
  const d = span / n
  for (let j = 0; j < rows.length; j += stride) {
    const cx = rows[j] / d + n / 2,
      cz = rows[j + 2] / d + n / 2,
      c = rows[j + 5],
      s = rows[j + 6]
    const a = rows[j + 7] / d,
      b = rows[j + 8] / d
    const rx = 3.5 * Math.hypot(c * a, s * b),
      rz = 3.5 * Math.hypot(s * a, c * b)
    const x0 = Math.max(0, Math.ceil(cx - rx)),
      x1 = Math.min(n, Math.floor(cx + rx))
    for (let z = Math.max(0, Math.ceil(cz - rz)); z <= Math.min(n, cz + rz); z++) {
      for (let x = x0; x <= x1; x++) {
        const u = x - cx,
          v = z - cz,
          q = ((u * c + v * s) / a) ** 2 + ((v * c - u * s) / b) ** 2
        if (q > 12.25) continue
        const i = z * w + x,
          f = rows[j + 9] * Math.exp(-0.5 * q)
        h[i] += f * (rows[j + 1] + d * (u * rows[j + 3] + v * rows[j + 4]))
        foam[i] += f * rows[j + 10]
        ice[i] += f * rows[j + 11]
        weight[i] += f
      }
    }
  }
  for (let i = 0; i < size; i++) {
    if (!weight[i]) throw Error('Uncovered Gaussian surface')
    h[i] /= weight[i]
    foam[i] /= weight[i]
    ice[i] /= weight[i]
  }
  return { h, foam, ice, n }
}
export function errors(ref, fit, span) {
  let sum = 0,
    slope = 0
  const n = ref.n,
    d = span / n
  let prev = new Float64Array(n + 1)
  for (let z = 0, i = 0; z <= n; z++) {
    let last = 0
    for (let x = 0; x <= n; x++, i++) {
      const delta =
        sample(
          fit.h,
          fit.n + 1,
          Math.min(fit.n - 0.000001, (x * fit.n) / n),
          Math.min(fit.n - 0.000001, (z * fit.n) / n),
        ) - ref.h[i]
      sum += delta * delta
      if (x) slope += ((delta - last) / d) ** 2
      if (z) slope += ((delta - prev[x]) / d) ** 2
      last = prev[x] = delta
    }
  }
  return { heightRMS: Math.sqrt(sum / ref.h.length), slopeRMS: Math.sqrt(slope / (n * (n + 1))) }
}
// Smoothstep through the transition region, in the same physical coordinates.
export function blend(ref, fit, t) {
  const n = ref.n,
    o = { ...ref }
  for (const key of ['h', 'foam', 'ice']) {
    const a = (o[key] = new Float32Array(ref.h.length))
    for (let z = 0, i = 0; z <= n; z++)
      for (let x = 0; x <= n; x++, i++) {
        const value = sample(
          fit[key],
          fit.n + 1,
          Math.min(fit.n - 0.000001, (x * fit.n) / n),
          Math.min(fit.n - 0.000001, (z * fit.n) / n),
        )
        a[i] = t * (ref[key]?.[i] ?? 0) + (1 - t) * value
      }
  }
  return o
}
