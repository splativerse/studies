import { field } from '../src/field.js'
import { preset } from '../src/model.js'
for (const name of ['Ocean swell', 'Shallow shelf', 'Rain on a pool', 'Drain vortex', 'Lava run']) {
  const p = preset(name)
  const t = performance.now()
  const model = field(p, 1729, 160)
  const setup = performance.now() - t
  for (let i = 0; i < 12; i++) model.frame(i / 60)
  const frames = []
  for (let i = 0; i < 60; i++) {
    const start = performance.now()
    model.frame(i / 60)
    frames.push(performance.now() - start)
  }
  frames.sort((a, b) => a - b)
  console.log(
    name,
    '| setup',
    setup.toFixed(2),
    'ms | median',
    frames[30].toFixed(2),
    'ms | p95',
    frames[56].toFixed(2),
    'ms',
  )
}
