import assert from 'node:assert/strict'
import { createFlow } from '../src/flow.js'
import { weather } from '../src/weather.js'
import { cloud } from '../src/volume.js'
import { light, transmissionError } from '../src/render.js'

// Rebuild only the visible destination. Return to tick 64 after each trial
// to avoid measuring an already cached destination. Discard three warmups.
const frame = createFlow(),
  times = []
const start = frame('fluid', 64)
for (let i = 0; i < 13; i++) {
  const t = performance.now(),
    dest = frame('fluid', 1000064),
    a = performance.now()
  const s = weather(dest).site(152),
    b = performance.now()
  const v = cloud(s.seed, s.recipe.params, 96),
    c = performance.now()
  const changed = light(v, 64),
    d = performance.now()
  if (i >= 3) times.push([a - t, b - a, c - b, d - c, d - t])
  if (!i) {
    // Two supplied daylight angles isolate relighting from weather evolution.
    const before = light(v, 12)
    assert(transmissionError(v, before, changed) > 0)
    console.log(
      'tick',
      dest.tick,
      'steps',
      dest.steps,
      s.kind,
      'weighted transmission difference',
      transmissionError(v, before, changed),
    )
    assert.deepEqual(dest.data, createFlow()('fluid', 1000064).data)
  }
  assert.deepEqual(start.data, frame('fluid', 64).data)
}
const median = (k) => {
  let arr = times.map((x) => x[k]).sort((x, y) => x - y)
  return (arr[4] + arr[5]) * 0.5
}
console.log('field, site, 96^3 cloud, lighting, total (ms)', [0, 1, 2, 3, 4].map(median))
