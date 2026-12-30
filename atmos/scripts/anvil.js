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
for (const [name, budget] of [
  ['gaussian', 0],
  ['bezier', 0],
  ['bezier', 0.5],
  ['bezier', 1],
  ['bezier', 2],
]) {
  const start = performance.now(),
    f = projectBodies(v, name, 2, 4, budget)
  const ms = performance.now() - start
  let spill = 0,
    total = 0
  let a = 0,
    b = 0,
    all = 0,
    r = 0
  for (let i = 0; i < f.sigma.length; i++) {
    const y = Math.floor(i / 160) % 160,
      err = (f.sigma[i] - v.sigma[i]) ** 2,
      ref = v.sigma[i] ** 2
    if (!v.sigma[i]) spill += f.sigma[i]
    total += f.sigma[i]
    all += err
    r += ref
    if (y >= 130) {
      a += err
      b += ref
    }
  }
  console.log(
    name,
    budget,
    f.fitted.length,
    v.state.stop,
    'upper relative RMS',
    Math.sqrt(a / b),
    'all',
    Math.sqrt(all / r),
    'clear fraction',
    spill / total,
    'fit ms',
    ms,
  )
}
