// Use only the inland slopes of the cached prediction. Removing the broad
// elevation first keeps its sea, mountain locations and datum out of other worlds.
import { noiseField, random, clamp, mix } from '../../atlas/paint.js'
import { coastHeights } from './region.js'

let textures
function texture(offset) {
  const raw = coastHeights()
  const n = 320
  const crop = Float32Array.from(
    { length: n * n },
    (_, k) => raw[offset + (k % n) + 1024 * Math.floor(k / n)],
  )
  // A separable tent filter, transposing after each box pass.
  function blur(a) {
    const b = new Float32Array(a.length)
    for (let y = 0; y < n; y++) {
      const at = (x) => a[y * n + Math.min(n - 1, Math.max(x, 0))]
      let sum = 0
      for (let x = -15; x <= 15; x++) sum += at(x)
      for (let x = 0; x < n; x++) {
        b[x * n + y] = sum / 31
        sum += at(x + 16) - at(x - 15)
      }
    }
    return b
  }
  const base = blur(blur(blur(blur(crop))))
  const residual = (k) => crop[k] - base[k]
  // Overlap the ends in both directions, including the shared corner.
  const fade = (x) => 0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, x / 64))
  const data = Float32Array.from({ length: 65536 }, (_, k) => {
    const x = k % 256,
      y = k >> 8
    const row = (j) => {
      const i = x + n * j
      return x < 64 ? mix(residual(i), residual(i + 256), fade(x)) : residual(i)
    }
    return y < 64 ? mix(row(y), row(y + 256), fade(y)) : row(y)
  })
  const rms = Math.sqrt(data.reduce((sum, v) => sum + v * v, 0) / data.length)
  for (let i = 0; i < data.length; i++) data[i] /= rms
  return data
}
function read(grid, x, y) {
  const a = Math.floor(x),
    b = Math.floor(y)
  const row = (j) => mix(grid[j + (a & 255)], grid[j + ((a + 1) & 255)], x - a)
  return mix(row((b & 255) * 256), row(((b + 1) & 255) * 256), y - b)
}

export function reliefDetail(p) {
  textures ??= [texture(0), texture(340), texture(700)]
  const rng = random(p.landSeed ^ 0x71bc)
  const noise = noiseField(p.landSeed ^ 0xe16a)
  const scale = p.radiusKm * 1000
  const gain = (p.detailPct / 100) * Math.sqrt(p.peakKm / 4)
  // In metres, independent of tile address, requested resolution and camera.
  const bands = [
    [870, 124],
    [90, 44],
    [11, 6],
    [1.4, 0.8],
  ].map(([pitch, amp], i) => {
    const angle = 2 * Math.PI * rng()
    return {
      pitch,
      amp,
      c: Math.cos(angle),
      s: Math.sin(angle),
      u: rng() * 256,
      v: rng() * 256,
      grid: textures[i % 3],
    }
  })
  const shore = p.medium !== 'none' && p.coverage > 0 && p.coverage < 100
  const arid = p.medium === 'none' || !p.coverage
  return ([x, y, z], g, footprint = 0) => {
    const h = g.height
    if (!gain || footprint >= 14000) return h
    const wx = x ** 6,
      wy = y ** 6,
      wz = z ** 6
    let sum = 0
    for (const { pitch, amp, c, s, u, v, grid } of bands) {
      const weight = clamp(2 - footprint / (pitch * 8))
      if (!weight) break
      const k = scale / pitch
      const a = x * k,
        b = y * k,
        d = z * k
      // Bend each projection in body space to break repetition across mountain chains.
      const du = u + 31 * noise(a / 142, b / 142, d / 142)
      const dv = v + 31 * noise(b / 142 + 17, d / 142, a / 142)
      sum +=
        weight *
        amp *
        (wx * read(grid, b * c - d * s + du, d * c + b * s + dv) +
          wy * read(grid, d * c - a * s + du, a * c + d * s + dv) +
          wz * read(grid, a * c - b * s + du, b * c + a * s + dv))
    }
    const settled = Math.max(
      g.basalt ?? 0,
      clamp(g.craterSedimentM / 65),
      clamp((g.fillM ?? 0) / 160),
      clamp(g.blanketM / 220),
    )
    const mountain = clamp(1.65 * g.convergence + 0.65 * g.rift + Math.max(h, 0) / 4800)
    const shelf = shore ? Math.exp(-Math.abs(h) / 240) : 0
    const relief = mix(h < 0 ? 0.21 + 0.58 * g.rift : 0.23 + 0.81 * mountain, 0.83, shelf)
    // Limit dissection on dry surfaces and young deposits. Preserve the
    // underlying crater shape even in rugged terrain.
    const strength =
      gain *
      relief *
      (1 - 0.82 * settled) *
      (1 - 0.88 * g.shell) *
      (arid ? 0.42 : 1) *
      (1 - 0.72 * clamp(Math.abs(g.impactM) / 220))
    const change = (strength * sum) / Math.hypot(wx, wy, wz)
    // Only a mixed reservoir admits local bays and islands. The continuous
    // shoulder limits their vertical reach without clipping new flats.
    const limit = Math.abs(h) * 0.85 + shelf * 220
    return limit ? h + (limit * change) / Math.hypot(limit, change) : h
  }
}
