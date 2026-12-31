import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const out = process.argv[2] ?? 'out/polar'
const counts = JSON.parse(readFileSync(join(out, 'counts.json')))
const images = {}
for (const key of Object.keys(counts)) {
  images[key] = 'data:image/png;base64,' + readFileSync(join(out, key + '.png')).toString('base64')
}
const html = readFileSync(new URL('polar.html', import.meta.url), 'utf8')
writeFileSync(
  new URL('../../dist/polar-spike.html', import.meta.url),
  html.replace('/* RESULTS */', () => JSON.stringify({ images, counts })),
)
