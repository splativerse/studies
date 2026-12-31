// Build the comparison from the recorded runs without a server or GPU.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const directory = process.argv[2] ?? 'out/spectral'
const read = (name) => readFileSync(join(directory, name))
const report = JSON.parse(read('report.json')),
  images = {}
for (const world of ['earth', 'jupiter'])
  for (const solver of ['burgers', 'filtered', 'projected'])
    for (const view of ['orbit', 'detail', 'front']) {
      const key = [world, solver, view].join('-')
      images[key] = 'data:image/png;base64,' + read(key + '.png').toString('base64')
    }
const page = readFileSync(new URL('./viewer.html', import.meta.url), 'utf8')
writeFileSync(
  new URL('../../dist/flow-spike.html', import.meta.url),
  page.replace('=DATA', () => '=' + JSON.stringify({ images, report }).replaceAll('<', '\\u003c')),
)
