// Directional textures evaluated on a unit sphere, independent of display resolution.
export const clamp = (x) => Math.max(0, Math.min(1, x))
export const mix = (a, b, t) => a + (b - a) * t
export const blend = (a, b, t) => a.map((v, i) => mix(v, b[i], clamp(t)))
export function random(seed) {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}
export function noiseField(seed) {
  const roll = random(seed)
  const table = Float32Array.from({ length: 65536 }, () => roll() * 2 - 1)
  return function noise(x, y, z = 0) {
    const i = Math.floor(x),
      j = Math.floor(y),
      k = Math.floor(z)
    const hash = i + j * 173 + k * 1987
    x -= i
    y -= j
    z -= k
    x *= x * (3 - 2 * x)
    y *= y * (3 - 2 * y)
    z *= z * (3 - 2 * z)
    const a = hash & 65535,
      b = (hash + 173) & 65535,
      c = (hash + 1987) & 65535,
      d = (hash + 2160) & 65535
    return mix(
      mix(mix(table[a], table[(a + 1) & 65535], x), mix(table[b], table[(b + 1) & 65535], x), y),
      mix(mix(table[c], table[(c + 1) & 65535], x), mix(table[d], table[(d + 1) & 65535], x), y),
      z,
    )
  }
}
export const discFraction = 0.96
export function renderDisc(canvas, size, paint) {
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d'),
    frame = context.createImageData(size, size)
  const r = (size * discFraction) / 2
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = (i + 0.5 - size / 2) / r,
        y = (j + 0.5 - size / 2) / r,
        d = x * x + y * y
      if (d >= 1) continue
      const rgb = paint(x, y, Math.sqrt(1 - d), i, j)
      if (!rgb) continue
      const k = 4 * (j * size + i)
      frame.data[k] = rgb[0]
      frame.data[k + 1] = rgb[1]
      frame.data[k + 2] = rgb[2]
      frame.data[k + 3] = 255 * clamp((1 - d) * r * 0.65)
    }
  context.putImageData(frame, 0, 0)
}
