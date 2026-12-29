// Run independently of the atlas block-baseline experiments.
import { writeFile } from 'node:fs/promises'
import { defaults } from '../src/model.js'
import { generate, layers } from '../src/system.js'
import { cellVolume } from '../src/cell.js'
import { projectBodies, interior, refine } from '../src/bodies.js'
import { fit, reconstruct } from '../src/gaussian.js'
import { light, render, camera, error, transmissionError } from '../src/render.js'
const results = []
const n = 96
for (const seed of [1729, 7, 305]) {
  const recipe = {
    tool: 'Atmos systems',
    version: 1,
    type: 0,
    minutes: 30,
    coupled: true,
    seed,
    params: { ...defaults, solar: 30 },
    layers: { ...layers, low: 0 },
  }
  const v = cellVolume(generate(recipe), 0, n)
  const lamp = [n / 2, Math.round((n - 1) * 0.55), n / 2]
  const reference = interior(v, lamp)
  const cameras = [0, 1, 2, 3, 4, 5].map((i) => camera(v, (i * Math.PI) / 3, 0.18))
  const refs = cameras.map((cam) => render(v, reference, cam, 160))
  const blocks = fit(v, 4)
  for (const [profile, hardness, iterations, quality = 0] of [
    ['blocks', 0, 0],
    ['gaussian', 0, 1],
    ['gaussian', 0, 4],
    ['compact', 1, 4],
    ['compact', 2, 4],
    ['compact', 4, 4],
    ['compact', 8, 4],
    ['compact', 2, 4, 25],
    ['compact', 2, 4, 60],
    ['compact', 2, 4, 90],
  ]) {
    let approx =
      profile === 'blocks' ? reconstruct(v, blocks) : projectBodies(v, profile, hardness, iterations)
    if (quality) approx = refine(v, approx, quality)
    const illumination = interior(approx, lamp)
    let alpha = 0,
      lit = 0
    for (const [i, cam] of cameras.entries()) {
      const target = refs[i],
        image = render(approx, illumination, cam, 160)
      alpha += error(target, image)
      let count = 0,
        difference = 0
      for (let j = 0; j < target.length; j += 4) {
        if (!(target[j + 3] || image[j + 3])) continue
        count++
        for (let c = 0; c < 3; c++)
          difference +=
            Math.abs(target[j + c] * target[j + 3] - image[j + c] * image[j + 3]) / (3 * 255 * 255)
      }
      lit += difference / Math.max(1, count)
    }
    // Vertical curvature of the residual in layer-integrated extinction.
    // Large values can flag false horizontal bands, but aren't specific to them.
    const rows = new Float64Array(n)
    let total = 0
    for (let i = 0; i < v.sigma.length; i++) {
      rows[Math.floor(i / n) % n] += approx.sigma[i] - v.sigma[i]
      total += v.sigma[i]
    }
    let rough = 0
    for (let y = 1; y < n - 1; y++) rough += Math.abs(rows[y - 1] - 2 * rows[y] + rows[y + 1])
    results.push({
      seed,
      profile,
      hardness,
      iterations,
      quality,
      count: approx.fitted?.length ?? blocks.count,
      alpha: alpha / cameras.length,
      lampRGB: lit / cameras.length,
      solar: transmissionError(v, light(v), light(approx)),
      rough: rough / total,
    })
  }
}
console.table(
  results.map((row) =>
    Object.fromEntries(
      Object.entries(row).map(([key, x]) => [key, typeof x === 'number' ? +x.toFixed(5) : x]),
    ),
  ),
)
if (process.argv.includes('--examples'))
  await writeFile('examples/profiles.json', JSON.stringify(results, null, 2) + '\n')
