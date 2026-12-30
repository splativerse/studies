import { noiseField } from './surface.js'

// Undecimated cubic B-spline transform on the torus. Holes between
// coefficients double at each pass. All five components move together.
function smooth(src, dst, n, step, vertical) {
  const mask = n - 1
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const offset = vertical ? y : x
      const start = vertical ? x * 5 : y * n * 5
      const stride = vertical ? n * 5 : 5
      const i = 5 * (y * n + x)
      const a = start + ((offset - 2 * step) & mask) * stride
      const b = start + ((offset - step) & mask) * stride
      const c = start + ((offset + step) & mask) * stride
      const d = start + ((offset + 2 * step) & mask) * stride
      for (let j = 0; j < 5; j++)
        dst[i + j] = (src[a + j] + 4 * src[b + j] + 6 * src[i + j] + 4 * src[c + j] + src[d + j]) / 16
    }
}
function accumulate(src, out, n, flow, gain, drift) {
  const mask = n - 1
  for (let i = 0; i < n * n; i++) {
    const x = (i & mask) + flow[4 * i] + flow[4 * i + 2] * drift
    const y = Math.floor(i / n) + flow[4 * i + 1] + flow[4 * i + 3] * drift
    const l = Math.floor(x),
      t = Math.floor(y),
      u = x - l,
      v = y - t
    const a = 5 * ((t & mask) * n + (l & mask)),
      b = 5 * ((t & mask) * n + ((l + 1) & mask))
    const c = 5 * (((t + 1) & mask) * n + (l & mask)),
      d = 5 * (((t + 1) & mask) * n + ((l + 1) & mask))
    for (let k = 0; k < 5; k++)
      out[i * 5 + k] +=
        gain *
        ((1 - v) * ((1 - u) * src[a + k] + u * src[b + k]) + v * ((1 - u) * src[c + k] + u * src[d + k]))
  }
}
// Consumes the input buffer. Detail bands telescope to the input when
// deformation is zero and both gain controls are at unity.
export function wavelet(field, n, seed, { warp, drift, fine, medium }) {
  const noise = noiseField(seed ^ 0x31fa)
  const flow = new Float32Array(4 * n * n)
  for (let i = 0; i < n * n; i++) {
    const u = (i % n) / n,
      v = Math.floor(i / n) / n
    flow[i * 4] = n * warp * 0.002 * noise(u, v, 4)
    flow[i * 4 + 1] = n * warp * 0.002 * noise(u + 0.41, v + 0.17, 5)
    flow[i * 4 + 2] = drift * 0.018 * noise(u, v, 12)
    flow[i * 4 + 3] = drift * 0.018 * noise(u + 0.15, v, 11)
  }
  const out = new Float32Array(field.length)
  const tmp = new Float32Array(field.length)
  let low = new Float32Array(field.length)
  for (let step = 1; step <= n / 32; step *= 2) {
    smooth(field, tmp, n, step, false)
    smooth(tmp, low, n, step, true)
    for (let j = 0; j < field.length; j++) field[j] -= low[j]
    const small = step <= n / 128
    accumulate(field, out, n, flow, (small ? fine : medium) / 100, small ? step : step * 0.45)
    ;[field, low] = [low, field]
  }
  accumulate(field, out, n, flow, 1, 0)
  return out
}
