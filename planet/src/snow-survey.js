// A finite registered survey owns the datum, six-sample terrain stencil and
// budget lattice. Each chart starts at (east,south) and advances in its own
// quarter-turn frame. Duplicate samples must describe the very same source.
import { retention, placeSnow } from './snow-placement.js'

import { assemble, visit } from './registered-grid.js'

export function surveySnow(n, charts, forcing) {
  const source = assemble(n, charts, ['heightM', 'mass', 'persistent', 'wet'])
  if (!source.wet.every((v) => v === 0 || v === 1)) throw Error('Invalid wet mask')
  const preference = retention(source.heightM, n, forcing)
  const grid = placeSnow({ n, ...source, preference })
  function page(frame) {
    const { width, height } = frame
    const output = {}
    for (const [key, field] of Object.entries(grid)) {
      let crop
      visit(n, frame, (i, j) => {
        if (!j) crop = new Float32Array(width * height)
        crop[j] = field[i]
      })
      output[key] = crop
    }
    return output
  }
  return { ...grid, page }
}
