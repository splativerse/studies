// The same fixed site in the study renderer, without inspector markers.
// Pipe to an image viewer or convert the portable pixmap to a PNG.
import { preset, experiment } from '../src/model.js'
import { render } from '../src/render.js'

const planet = experiment({ ...preset('Snow line'), geology: 'volcanic', ventVariety: 95, wearPct: 45 })
const field = planet.frame()[1].field
const vent = planet.terrain.layers.vents.find((v) => v.id === 57365)
const [x, y, z] = vent.up
const longitude = (Math.atan2(x, z) * 180) / Math.PI
const latitude = (Math.asin(y) * 180) / Math.PI
const n = 480
const views = [1, 6, 90]
const width = n * views.length
const out = Buffer.alloc(3 * width * n)
for (const [j, zoom] of views.entries()) {
  const data = render(field, n, longitude, 'surface', latitude, zoom)
  const pitch = (field.settings.radiusKm * 2000) / (0.94 * n * zoom)
  console.error('Vent', vent.id, zoom + '×', Math.round(pitch), 'm/px at centre')
  for (let i = 0; i < n * n; i++) {
    const a = data[4 * i + 3] / 255
    const k = width * Math.floor(i / n) + n * j + (i % n)
    for (let c = 0; c < 3; c++) out[3 * k + c] = Math.round(10 + a * (data[4 * i + c] - 10))
  }
}
process.stdout.write('P6\n' + width + ' ' + n + '\n255\n')
process.stdout.write(out)
