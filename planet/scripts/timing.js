// Run separately from tests. Each interval includes integer and fractional ticks.
import { preset, experiment } from '../src/model.js'
import { render } from '../src/render.js'
const cases = [
  { ...preset('Mixed coast'), jets: 'trades', spin: 0.13, eddies: 5, inflow: 0.2 },
  { ...preset('Snow line'), deposits: 'off' },
  preset('Snow line'),
  preset('Narrow jets'),
  preset('Fast jets'),
]
const median = (a) => +a.sort((x, y) => x - y)[Math.floor(a.length / 2)].toFixed(1)
for (const p of cases) {
  const run = experiment(p)
  const start = performance.now()
  run.frame(64)
  const firstMS = Math.round(performance.now() - start)
  const solve = [],
    draw = [],
    seek = [],
    wind = []
  for (let i = -3; i < 9; i++) {
    const t = performance.now()
    const pair = run.frame(64 + i / 3)
    const u = performance.now()
    for (const { field } of pair) render(field, 210)
    const v = performance.now()
    for (const { field } of pair) render(field, 210, 0, 'wind')
    if (i >= 0) {
      solve.push(u - t)
      draw.push(v - u)
      wind.push(performance.now() - v)
    }
  }
  for (const tick of [1000001, 64, 4000000000]) {
    const t = performance.now()
    run.frame(tick)
    seek.push(performance.now() - t)
  }
  console.log({
    world: p.world,
    deposits: p.deposits,
    firstMS,
    pairMS: median(solve),
    weatherMS: median(draw),
    windMS: median(wind),
    seekMS: median(seek),
  })
}
