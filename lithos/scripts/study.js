import { defaults, worlds, derive } from '../src/model.js'
import { specimen, measure } from '../src/rock.js'
console.log('Sphericity of a 450 mm sample, averaged over seeds 7, 199, 1729 at mesh level 5')
const data = []
for (const world of Object.keys(worlds)) {
  const p = { ...defaults, world, size: 450 }
  const { material, origin } = derive(p)
  const result = { world, material, origin }
  for (const exposure of [0, 33, 67, 100]) {
    const values = [7, 199, 1729].map(
      (seed) => measure(specimen(seed, { ...p, exposure }, 5).geometry).sphericity,
    )
    result['wear ' + exposure] = +(values.reduce((a, b) => a + b) / 3).toFixed(3)
  }
  data.push(result)
}
console.table(data)
