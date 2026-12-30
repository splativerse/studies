import { defaults } from '../src/model.js'
import { layers, generate } from '../src/system.js'
import { cellVolume } from '../src/cell.js'
import { projectBodies } from '../src/bodies.js'
const params = { ...defaults, solar: 30, rh: 89, temp: 31, lapse: 8.3, cap: 9, lift: 1.4, width: 3 }
const recipe = {
  tool: 'Atmos systems',
  version: 1,
  type: 0,
  minutes: 30,
  coupled: true,
  params,
  seed: 1729,
  layers: { ...layers, low: 0 },
}
const v = cellVolume(generate(recipe), 0, 160)
for (const name of ['gaussian', 'bezier']) {
  const start = performance.now(),
    f = projectBodies(v, name)
  let a = 0,
    b = 0,
    all = 0,
    r = 0
  for (let i = 0; i < f.sigma.length; i++) {
    const y = Math.floor(i / 160) % 160,
      err = (f.sigma[i] - v.sigma[i]) ** 2,
      ref = v.sigma[i] ** 2
    all += err
    r += ref
    if (y >= 130) {
      a += err
      b += ref
    }
  }
  console.log(
    name,
    v.state.stop,
    'upper relative RMS',
    Math.sqrt(a / b),
    'all',
    Math.sqrt(all / r),
    'ms',
    performance.now() - start,
  )
}
