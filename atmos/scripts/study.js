import { writeFile } from 'node:fs/promises'
import { cloud } from '../src/volume.js'
import { defaults, studies } from '../src/model.js'
import { inventory } from '../src/rain.js'
import { adaptive, fit, reconstruct } from '../src/gaussian.js'
import { camera, light, render, error, transmissionError } from '../src/render.js'
import { packet, sampleRecipe } from '../src/packet.js'
const results = []
for (const name of ['Cloud onset', 'Marine layer', 'Methane over Titan', 'Dry boundary']) {
  const v = cloud(1729, { ...defaults, ...studies[name][0] }, 96)
  const cameras = Array.from({ length: 6 }, (_, i) => camera(v, (i * Math.PI) / 3, i % 2 ? 0.32 : -0.18))
  const a = light(v)
  const refs = cameras.map((cam) => render(v, a, cam, 160))
  for (const block of [2, 4, 8, 0]) {
    const f = block ? fit(v, block) : adaptive(v),
      proxy = reconstruct(v, f),
      b = light(proxy)
    const mae = cameras.map((cam, i) => error(refs[i], render(proxy, b, cam, 160)))
    results.push({
      name,
      block,
      count: f.count,
      warmReference: inventory(v).warm_conversion_kg,
      warmFit: inventory(proxy).warm_conversion_kg,
      liquidKg: inventory(v).liquid_kg,
      alphaMAE: mae.reduce((x, y) => x + y) / mae.length,
      transmissionMAE: transmissionError(v, a, b),
    })
    if (process.argv.includes('--examples') && block === 4) {
      const path = 'examples/' + name.toLowerCase().replaceAll(' ', '-')
      await writeFile(path + '.json', JSON.stringify(sampleRecipe(v, f), null, 2) + '\n')
      if (name === 'Cloud onset') await writeFile(path + '.zip', await packet(v, f))
    }
  }
}
console.table(results)
if (process.argv.includes('--examples'))
  await writeFile('examples/budget.json', JSON.stringify(results, null, 2) + '\n')
