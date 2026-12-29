export const RATE = 24000,
  DURATION = 12,
  N = 1024,
  HOP = N / 2
export const TAU = 2 * Math.PI
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
export function random(seed) {
  // Mulberry32 with an independent state per generated take.
  return () => {
    let x = (seed = (seed + 0x6d2b79f5) | 0)
    x = Math.imul(x ^ (x >>> 15), x | 1)
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}
const sine = Float64Array.from({ length: N }, (_, i) => Math.sin((TAU * i) / N))
const cosine = Float64Array.from({ length: N }, (_, i) => Math.cos((TAU * i) / N))
export const windowFn = Float64Array.from({ length: N }, (_, i) => Math.sin((Math.PI * (i + 0.5)) / N))
export function fft(re, im, inverse = false) {
  for (let i = 1, j = 0; i < N; i++) {
    let bit = N >> 1
    while (j & bit) {
      j ^= bit
      bit >>= 1
    }
    j |= bit
    if (j <= i) continue
    const a = re[i],
      b = im[i]
    re[i] = re[j]
    im[i] = im[j]
    re[j] = a
    im[j] = b
  }
  for (let half = 1; half < N; half *= 2) {
    const stride = N / (2 * half)
    for (let i = 0; i < N; i += 2 * half)
      for (let j = i, k = 0; j < i + half; j++, k += stride) {
        const m = j + half,
          c = cosine[k],
          s = inverse ? sine[k] : -sine[k]
        const x = c * re[m] - s * im[m],
          y = s * re[m] + c * im[m]
        re[m] = re[j] - x
        im[m] = im[j] - y
        re[j] += x
        im[j] += y
      }
  }
  if (inverse)
    for (let k = 0; k < N; k++) {
      re[k] /= N
      im[k] /= N
    }
}
export function clip(start, duration, label, hz, x = 0, z = 0) {
  return { start, label, hz, x, z, samples: new Float32Array(Math.round(duration * RATE)) }
}
export function peak(samples) {
  let n = 0
  for (const x of samples) n = Math.max(n, Math.abs(x))
  return n
}
export function fade(samples, seconds = 0.012) {
  const n = Math.min(Math.floor(seconds * RATE), Math.floor(samples.length / 2))
  for (let i = 0; i < n; i++) {
    const level = Math.sin((i * Math.PI) / (2 * n)) ** 2
    samples[i] *= level
    samples[samples.length - 1 - i] *= level
  }
}
