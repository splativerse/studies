import { direction, owner } from './cube.js'

// Route potential overflow once for the whole body. No edge of a requested
// page is an outlet. IDs use face, row and column order on this fixed mesh.
export const basinWidth = 64
const steps = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
]
const diagonals = [...steps, [-1, -1], [1, -1], [-1, 1], [1, 1]]
export function basins(ground, radiusM, n = basinWidth, valleys = false) {
  const size = 6 * n * n
  const id = (face, x, z) => (face * n + z) * n + x
  const heightM = new Float32Array(size)
  const areaM2 = new Float64Array(size)
  // Solid angle of a rectangle on the unit cube projected to the sphere.
  const slope = Array.from({ length: n + 1 }, (_, i) => Math.tan(((i / n - 0.5) * Math.PI) / 2))
  const corner = (x, z) => Math.atan2(slope[x] * slope[z], Math.hypot(1, slope[x], slope[z]))
  for (let face = 0; face < 6; face++)
    for (let z = 0; z < n; z++)
      for (let x = 0; x < n; x++) {
        const i = id(face, x, z)
        heightM[i] = ground(direction(face, x + 0.5, z + 0.5, n))
        if (heightM[i] > 0)
          areaM2[i] =
            radiusM ** 2 * (corner(x + 1, z + 1) - corner(x, z + 1) - corner(x + 1, z) + corner(x, z))
      }
  // A dry body or an unresolved island-sized sea has no known ocean sink.
  const routes = flood(
    heightM,
    areaM2,
    (i) => heightM[i] <= 0,
    (i, visit) => {
      const face = Math.floor(i / (n * n)),
        x = i % n,
        z = Math.floor(i / n) % n
      for (const [dx, dz] of valleys ? diagonals : steps) {
        // The corner belongs to three cells. There is no fourth diagonal.
        if ((x + dx < 0 || x + dx >= n) && (z + dz < 0 || z + dz >= n)) continue
        const next = id(...owner(face, x + dx, z + dz, n))
        visit(next)
      }
    },
    0,
    valleys,
  )
  return routes && { width: n, heightM, ...routes }
}

// A fixed mesh supplies its own outlets and neighbour topology. Accumulate
// area in reverse flood order so each parent receives all of its tributaries.
export function flood(heightM, areaM2, isSink, neighbours, baseLevel = 0, valleys = false) {
  const size = heightM.length
  const spillM = new Float32Array(size)
  const receiver = new Int32Array(size).fill(-2),
    outlet = new Int32Array(size)
  const heap = [],
    order = []
  // On filled flats, follow the buried valley floor before using stable
  // cell IDs. Retain the ID-only rule for existing surface revisions.
  const before = (a, b) => {
    if (spillM[a] !== spillM[b]) return spillM[a] < spillM[b]
    if (valleys && heightM[a] !== heightM[b]) return heightM[a] < heightM[b]
    return a < b
  }
  function push(i, down) {
    receiver[i] = down
    outlet[i] = down < 0 ? i : outlet[down]
    spillM[i] = Math.max(heightM[i], down < 0 ? baseLevel : spillM[down])
    let j = heap.length
    while (j > 0 && before(i, heap[(j - 1) >> 1])) {
      heap[j] = heap[(j - 1) >> 1]
      j = (j - 1) >> 1
    }
    heap[j] = i
  }
  function pop() {
    const first = heap[0],
      last = heap.pop()
    if (heap.length) {
      let j = 0
      while (2 * j + 1 < heap.length) {
        let k = 2 * j + 1
        if (k + 1 < heap.length && before(heap[k + 1], heap[k])) k++
        if (before(last, heap[k])) break
        heap[j] = heap[k]
        j = k
      }
      heap[j] = last
    }
    return first
  }

  for (let i = 0; i < size; i++) if (isSink(i)) push(i, -1)
  if (!heap.length) return null
  while (heap.length) {
    const i = pop()
    order.push(i)
    neighbours(i, (next) => {
      if (receiver[next] === -2) push(next, i)
    })
  }
  for (let j = order.length - 1; j >= 0; j--) {
    const i = order[j]
    if (receiver[i] >= 0) areaM2[receiver[i]] += areaM2[i]
  }
  return { spillM, areaM2, receiver, outlet }
}
