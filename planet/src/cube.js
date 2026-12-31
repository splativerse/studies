// Bodies' tangent cube. +Y north, longitude zero +Z, east towards +X.
// Axes are signed, one-based [up, increasing x, increasing z].
const frames = [
  [1, -3, -2],
  [-1, 3, -2],
  [2, 1, 3],
  [-2, 1, -3],
  [3, 1, -2],
  [-3, -1, -2],
]
export const pages = 65536
export const span = 64

// Exact +/-1 endpoints and symmetric slopes make the samples on the two
// faces of an edge identical even when their indices run in opposite order.
function slope(i, n) {
  if (i === 0) return -1
  if (i === n) return 1
  return Math.tan(((i / n - 0.5) * Math.PI) / 2)
}
export function direction(face, x, z, n) {
  const p = []
  const [up, east, south] = frames[face]
  for (const [axis, v] of [
    [up, 1],
    [east, slope(x, n)],
    [south, slope(z, n)],
  ])
    p[Math.abs(axis) - 1] = Math.sign(axis) * v || 0
  const r = Math.hypot(...p)
  return p.map((v) => v / r)
}

// Fold a one-cell border to the owning face. A vertex has no diagonal
// neighbour. Ray fills the unused halo slot with the nearest finite cell.
export function owner(face, x, z, n) {
  const offX = x < 0 || x >= n,
    offZ = z < 0 || z >= n
  if (!offX && !offZ) return [face, x, z]
  if (offX && offZ) return [face, Math.max(0, Math.min(n - 1, x)), Math.max(0, Math.min(n - 1, z))]
  const [up, east, south] = frames[face]
  const outward = offX ? (x < 0 ? -east : east) : z < 0 ? -south : south
  const neighbor = frames.findIndex((f) => f[0] === outward)
  function index(axis) {
    if (axis === up) return n - 1
    if (axis === -up) return 0
    if (axis === east) return x
    if (axis === -east) return n - 1 - x
    return axis === south ? z : n - 1 - z
  }
  return [neighbor, index(frames[neighbor][1]), index(frames[neighbor][2])]
}

export function pageSize(face, x, z, level) {
  if (
    ![face, x, z, level].every(Number.isInteger) ||
    face < 0 ||
    face > 5 ||
    level < 0 ||
    level > 16 ||
    x < 0 ||
    z < 0 ||
    x >= pages / 2 ** level ||
    z >= pages / 2 ** level
  )
    throw Error('Invalid tangent cube tile')
  return pages / 2 ** level
}

// Invert direction() into continuous level-zero page coordinates.
export function locate(up) {
  const axis = (a) => Math.sign(a) * up[Math.abs(a) - 1]
  const face = frames.findIndex(([a]) => axis(a) === Math.max(...up.map(Math.abs)))
  return project(up, face, pages)
}

// Project into a particular chart, allowing coordinates beyond its edge.
export function project(up, face, n) {
  const [normal, east, south] = frames[face]
  const axis = (a) => Math.sign(a) * up[Math.abs(a) - 1]
  const depth = axis(normal)
  if (depth <= 0) return null
  const along = (a) => n * (0.5 + (2 * Math.atan(axis(a) / depth)) / Math.PI)
  return { face, x: along(east), z: along(south) }
}
