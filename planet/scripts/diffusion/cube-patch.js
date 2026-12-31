import { noiseField, clamp } from '../../../atlas/paint.js'
import { project } from '../../src/cube.js'

// The 112-cell face has an eight-cell apron. Both neighbouring charts
// contribute on the edge and all three contribute at a cube corner.
const width = 128,
  interior = 112,
  plane = width * width
function cubic(a, b, c, d, t) {
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
}
function sample(values, k, u, v) {
  const row = (i) => cubic(values[i - 1], values[i], values[i + 1], values[i + 2], u)
  return cubic(row(k - width), row(k), row(k + width), row(k + 2 * width), v)
}

export function cubePatch({ terrainId, seed }, values, id, radiusM) {
  if (values.length !== 6 * 2 * plane || !values.every(Number.isFinite)) throw Error('Invalid cube guides')
  const noise = noiseField(seed ^ 0x74c1ab)
  function guide(up, onlyFace = null) {
    let sum = 0,
      height = 0,
      lower = 0
    for (let face = 0; face < 6; face++) {
      if (onlyFace !== null && onlyFace !== face) continue
      const p = project(up, face, interior)
      if (!p) continue
      const wx = clamp((6 + Math.min(p.x, interior - p.x)) / 12)
      const wz = clamp((6 + Math.min(p.z, interior - p.z)) / 12)
      if (!wx || !wz) continue
      const weight = wx * wx * (3 - 2 * wx) * wz * wz * (3 - 2 * wz)
      const x = p.x + 7.5,
        y = p.z + 7.5
      const i = Math.floor(x),
        j = Math.floor(y)
      const k = 2 * face * plane + j * width + i
      height += weight * sample(values, k, x - i, y - j)
      lower += weight * sample(values, k + plane, x - i, y - j)
      sum += weight
    }
    return { height: height / sum, lower: lower / sum }
  }
  function refine(up, broad) {
    const { height, lower } = guide(up)
    // Let the gap from the mean to the lower tail control local relief.
    // The guide stays soft where the model and the fixed coast disagree.
    const relief = Math.max(0, height - lower)
    const envelope = broad / (broad + 120)
    const regional = broad + 0.55 * envelope * (Math.max(0, height) - broad)
    let [x, y, z] = up,
      detail = 0
    for (let wavelength = 24000; wavelength >= 3; wavelength *= 0.35) {
      // Orthogonal change of basis decorrelates the lattice axes.
      const k = radiusM / wavelength
      const r = (2 * (x + y + z)) / 3
      ;[x, y, z] = [r - x, r - z, y - r]
      const warp = detail * 0.7
      detail += (wavelength / 24000) ** 1.13 * noise(x * k + warp, y * k - warp, z * k + warp)
    }
    const amplitude = Math.min(regional * 0.45, 14 + 0.24 * relief)
    return regional + envelope * amplitude * detail
  }
  return { terrainId, id, guide, refine }
}
