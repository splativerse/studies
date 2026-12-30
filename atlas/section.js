// Orthographic projection of a wedge removed about a tilted diameter.
// Both exposed half-discs lie in planes through the center of the body.
const tilt = 0.24,
  c = Math.cos(tilt),
  s = Math.sin(tilt)
export function section(opening) {
  const bias = Math.min(opening * 0.26, (180 - opening) * 0.42)
  const left = Math.sin(((opening / 2 - bias) * Math.PI) / 180)
  const right = Math.sin(((opening / 2 + bias) * Math.PI) / 180)
  return (u, v) => {
    const x = c * u - s * v,
      y = s * u + c * v
    const a = x / (x < 0 ? left : right)
    const rr = a * a + y * y
    if (rr > 1) return null
    return { a, y, r: Math.sqrt(rr) }
  }
}
