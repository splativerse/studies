// Regenerate the four-way comparisons from the same field and camera as the page.
import { writeFileSync } from 'node:fs'
import { png } from '../../atmos/src/packet.js'
import { experiment, preset } from '../src/model.js'
import { render } from '../src/render.js'

function compare(file, name, variants) {
  const n = 320,
    size = 2 * n
  const pixels = new Uint8Array(size * size * 4)
  for (const [i, params] of variants.entries()) {
    const { field } = experiment({ ...preset(name), ...params }).frame()[1]
    const image = render(field, n, 0, 'cloud', 8)
    for (let j = 0; j < n; j++) {
      const offset = ((Math.floor(i / 2) * n + j) * size + (i % 2) * n) * 4
      pixels.set(image.subarray(j * n * 4, (j + 1) * n * 4), offset)
    }
  }
  writeFileSync(new URL('../examples/' + file, import.meta.url), png(pixels, size))
}
compare(
  'belts.png',
  'Narrow jets',
  [18000, 70000].flatMap((radiusKm) => [2, 5].map((chemistrySeed) => ({ radiusKm, chemistrySeed }))),
)
compare(
  'ice.png',
  'Fast jets',
  [100, 40, 9, 0].map((bandContrast) => ({ bandContrast })),
)
