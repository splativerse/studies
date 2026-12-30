import { link, couplingDefaults } from './src/coupling.js'
import { defaults } from './src/bezier.js'
// Write one matched three-scale galaxy as JSON on stdout. No browser required.
import { initial } from './src/encounter.js'
import { galaxy, galaxies } from './src/galaxy.js'
import { catalog } from './src/model.js'
import { coarsen } from './src/coarsen.js'
import { packet } from '../atlas/export.js'
const [id = 'spiral', seed = '1729', count = '8000'] = process.argv.slice(2)
if (
  !galaxies.includes(id) ||
  !Number.isInteger(+seed) ||
  +seed < 0 ||
  +seed > 4294967295 ||
  ![2000, 8000, 24000, 64000].includes(+count)
) {
  console.error(
    'Expected a galaxy class, an unsigned 32-bit seed and a budget of 2000, 8000, 24000 or 64000.',
  )
  process.exit(1)
}
const settings = {
  ...defaults,
  ...couplingDefaults,
  ...(id === 'pair' ? initial : {}),
  id,
  seed: +seed,
  count: +count,
  arms: id === 'flocculent' ? 6 : 2,
  spread: 1,
  structure: 1,
  detail: ['spiral', 'barred', 'pair'].includes(id) ? 0.4 : 0.28,
  warp: 0.35,
  formation: 1,
  bulge: 1,
  dust: 1,
}
const fine = link(galaxy(settings), settings)
const middle = coarsen(fine.rows, fine.populations, 32)
const coarse = coarsen(middle.rows, middle.populations, 8)
function level({ rows, populations, parentOf, bins }) {
  return { bins, populations, rows: packet({ rows }, settings, catalog[id], 'cosmos').rows, parentOf }
}
console.log(
  JSON.stringify({
    format: 'galaxy-pyramid',
    version: 1,
    fine: packet(fine, settings, catalog[id], 'cosmos'),
    middle: level(middle),
    coarse: level(coarse),
  }),
)
