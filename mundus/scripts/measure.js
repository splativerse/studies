import { experiment, preset, worlds } from '../src/model.js'
import { render } from '../src/render.js'
import { cloud } from '../../atmos/src/volume.js'
const counts = {}
for (const name in worlds) {
  const [a, b] = experiment(preset(name)).frame()
  counts[name] = [a.count, b.count, b.sites.filter((s) => s.kind !== a.sites[s.id].kind).length]
}
const median = (a) => +a.sort((a, b) => a - b)[Math.floor(a.length / 2)].toFixed(2)
const costs = []
for (const mode of ['analytic', 'fluid'])
  for (const layers of [1, 2]) {
    const model = experiment({ ...preset('Mixed coast'), layers, mode })
    const simulation = [],
      preview = []
    for (let tick = 64; tick < 78; tick++) {
      const t = performance.now(),
        pair = model.frame(tick),
        u = performance.now()
      for (const { field } of pair) render(field, 210)
      if (tick >= 67) {
        simulation.push(u - t)
        preview.push(performance.now() - u)
      }
    }
    costs.push({ mode, layers, fieldPairMS: median(simulation), two210pxGlobesMS: median(preview) })
  }
const volumes = []
for (const upperMS of [-80, 0, 80]) {
  const site = experiment({ ...preset('Mixed coast'), upperMS }).frame()[1].sites[152]
  const { params, seed } = site.recipe
  const v = cloud(seed, params, 96)
  let mass = 0,
    weight = 0,
    xm = 0
  for (let k = 0; k < v.sigma.length; k++) {
    const w = v.sigma[k]
    mass += w
    if (Math.floor(k / v.n) % v.n < 0.7 * v.n) continue
    weight += w
    xm += w * (v.origin[0] + ((k % v.n) + 0.5) * v.step[0])
  }
  volumes.push({
    upperMS,
    seed,
    topM: site.topM,
    crownCentroidM: xm / weight,
    integratedExtinctionM2: mass * v.step.reduce((a, b) => a * b),
  })
}
console.log(JSON.stringify({ seed: 1729, tick: 64, counts, volumes, node: process.version, costs }, null, 2))
