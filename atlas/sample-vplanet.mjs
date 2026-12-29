// Pass the directory of a completed MiniNeptuneEvap/Dynamic run.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'

function read(body) {
  return readFileSync(join(process.argv[2], 'dynamic.' + body + '.forward'), 'utf8')
    .trim()
    .split(/\r?\n/)
    .slice(0, 101)
    .map((row) => row.trim().split(/\s+/).map(Number))
}
const planets = read('planet')
const stars = read('star')
assert.equal(planets.length, 101)
const rows = planets.map(([years, mass, hydrogen, radius, flux], i) => {
  const [elapsed, luminosity, xuv] = stars[i]
  assert.equal(elapsed, years)
  assert.equal(years, i * 100000)
  const row = [years / 1e6, luminosity, xuv, flux, mass, hydrogen, radius]
  assert(row.every(Number.isFinite))
  return row
})
console.log(
  JSON.stringify(
    {
      source:
        'https://github.com/VirtualPlanetaryLaboratory/vplanet/tree/v2.6.3/examples/MiniNeptuneEvap/Dynamic',
      initialStarAgeMyr: 1,
      stellarMassSolar: 1,
      orbitAU: 0.1,
      columns: [
        'elapsedMyr',
        'luminositySolar',
        'xuvSolar',
        'fluxXuvWm2',
        'massEarth',
        'hydrogenEarth',
        'radiusEarth',
      ],
      rows,
    },
    null,
    2,
  ),
)
