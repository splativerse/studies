// Full specimen geometry, excluding detached material and host surfaces.
import { Box3, Vector3 } from 'three'
import { defaults, studies } from '../src/model.js'
import { grow } from '../src/grow.js'
import { meshPlant, dispose } from '../src/mesh.js'

function measure(p, seed) {
  const plant = grow(seed, p)
  const model = meshPlant(plant)
  const size = new Box3()
    .setFromObject(plant.mat ? model.getObjectByName('Thallus') : model)
    .getSize(new Vector3())
  dispose(model)
  const metric = plant.mat ? Math.max(size.x, size.y, size.z) : size.y
  if (!Number.isFinite(metric) || metric <= 0) throw Error('Invalid measurement ' + JSON.stringify(p))
  return metric
}
const cases = [
  { gravity: 1 },
  { gravity: 2 },
  { gravity: 1, temp: -5, wetness: 10 },
  { gravity: 2, temp: -5, wetness: 10 },
]
console.log('preset,metric,reference_m,double_g_m,cold_dry_m,cold_dry_double_g_m')
for (const [name, [params]] of Object.entries(studies)) {
  const p = { ...defaults, ...params, age: 50, dieback: 0, orbit: 90 }
  const values = cases.map((c) => {
    if (p.wetness === 100 && c.wetness === 10) return ''
    const records = [1729, 0, 42, 307, 4294967295].map((seed) => measure({ ...p, ...c }, seed))
    return +records.sort((a, b) => a - b)[2].toPrecision(4)
  })
  console.log([name, name === 'Lichen mat' ? 'span' : 'height', ...values].join(','))
}
