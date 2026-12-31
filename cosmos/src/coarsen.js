import { stride } from '../../atlas/field.js'
// Aggregate each population independently. A group represents the sum of its
// children's weights, mean position, full covariance and linear color.
// Keep the child mapping so a learner can ask for just one neighborhood.
const entries = [
  [0, 0],
  [0, 1],
  [0, 2],
  [1, 1],
  [1, 2],
  [2, 2],
]
export function coarsen(rows, populations, bins) {
  const result = groupRows(rows, populations, (i) =>
    [0, 1, 2].map((k) => Math.floor((rows[i * stride + k] * bins) / 2)).join(','),
  )
  return { ...result, bins }
}
export function groupRows(rows, populations, keyFor) {
  const parents = [],
    parentOf = new Uint32Array(rows.length / stride),
    groups = []
  for (const pop of populations) {
    const start = parents.length
    const cells = new Map()
    for (let i = pop.start; i < pop.start + pop.count; i++) {
      const j = i * stride
      const key = keyFor(i)
      if (!cells.has(key)) {
        cells.set(key, parents.length)
        const row = Array(stride).fill(0)
        row[13] = rows[j + 13]
        parents.push(row)
      }
      const index = cells.get(key)
      parentOf[i] = index
      const row = parents[index]
      const w = rows[j + 9]
      // Weighted online update avoids loss of precision for compact kernels.
      const total = row[9] + w,
        step = w / total
      const delta = [0, 1, 2].map((k) => rows[j + k] - row[k])
      for (let k = 0; k < 6; k++) {
        const [a, b] = entries[k]
        row[k + 3] += w * rows[j + k + 3] + row[9] * step * delta[a] * delta[b]
      }
      for (let k = 0; k < 3; k++) {
        row[k] += delta[k] * step
        row[10 + k] += (rows[j + 10 + k] - row[10 + k]) * step
      }
      row[9] = total
    }
    groups.push({ ...pop, start, count: parents.length - start })
  }
  for (const row of parents) for (let k = 3; k < 9; k++) row[k] /= row[9]
  return {
    rows: Float64Array.from(parents.flat()),
    populations: groups,
    parentOf: Array.from(parentOf),
  }
}
