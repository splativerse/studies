import { banding } from '../src/banding.js'
// Compare the default fits and hold the number of components constant.
import { readFile, writeFile } from 'node:fs/promises'
import { interior } from '../src/bodies.js'
import { cloud } from '../src/volume.js'
import { adaptive, freeFit, reconstruct } from '../src/gaussian.js'
import { camera, error, light, render, transmissionError } from '../src/render.js'
const r = JSON.parse(await readFile('examples/lift-35.json', 'utf8'))
const results = []
for (const [lift, lapse] of [
  [2.4, 3],
  [4, 6.3],
  [4, 9.5],
]) {
  const v = cloud(r.seed, { ...r.params, lift, lapse }, r.resolution)
  const illumination = light(v)
  const cameras = Array.from({ length: 6 }, (_, i) => camera(v, 0.18 + (i * Math.PI) / 3, 0.21))
  const refs = cameras.map((cam) => render(v, illumination, cam, 360))
  const probe = [v.n / 2, Math.round(0.55 * (v.n - 1)), v.n / 2]
  const lamp = interior(v, probe)
  const baseline = adaptive(v)
  for (const [method, g] of [
    ['adaptive', baseline],
    ['free equal count', freeFit(v, true)],
    ['free', freeFit(v)],
  ]) {
    const proxy = reconstruct(v, g)
    const solar = light(proxy)
    const errors = cameras.map((cam, i) => error(refs[i], render(proxy, solar, cam, 360)))
    const layer = new Float64Array(v.n)
    let sum = 0,
      rough = 0
    for (let i = 0; i < v.sigma.length; i++) {
      layer[Math.floor(i / v.n) % v.n] += proxy.sigma[i] - v.sigma[i]
      sum += v.sigma[i]
    }
    for (let y = 1; y < v.n - 1; y++) rough += Math.abs(layer[y - 1] - 2 * layer[y] + layer[y + 1])
    results.push({
      lift,
      lapse,
      method,
      count: g.count,
      alpha: errors[0],
      sixViews: errors.reduce((s, x) => s + x, 0) / 6,
      rough: rough / sum,
      localXYZ: banding(v, proxy),
      lamp: transmissionError(v, lamp, interior(proxy, probe)),
      solar: transmissionError(v, illumination, solar),
    })
  }
}
console.table(results)
if (process.argv.includes('--examples'))
  await writeFile('examples/lift-results.json', JSON.stringify(results, null, 2) + '\n')
