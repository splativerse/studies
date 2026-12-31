// Repeatable check of material projected onto a detector without occultation.
import { profile, examples, ringField } from './src/model.js'
import { project } from './src/rings.js'
import { tau } from '../atlas/field.js'

const results = []
for (const [name, p] of Object.entries(examples)) {
  if (!('width' in p)) continue
  const bands = profile(p, 1729),
    rows = ringField(p, bands)
  const target = bands.reduce((v, b) => v + tau * b.r * b.dr * b.depth, 0)
  for (const degrees of [1, 21, 90]) {
    const a = (degrees * Math.PI) / 180
    const times = []
    let integrated
    for (let i = 0; i < 6; i++) {
      const start = performance.now()
      const { depth } = project(rows, 512, 512, 76, Math.sin(a), Math.cos(a), false)
      if (i) times.push(performance.now() - start)
      integrated = depth.reduce((x, y) => x + y, 0) / 76 ** 2
    }
    results.push({
      name,
      degrees,
      errorPercent: (100 * (integrated / target - 1)).toFixed(4),
      medianMs: times.sort((x, y) => x - y)[2].toFixed(1),
    })
  }
}
console.table(results)
