import { createFlow, width, height, stride } from '../src/flow.js'
import { weather, direction, siteCount } from '../src/weather.js'
import { globe } from '../src/globe.js'
import { cpus } from 'node:os'

function times(values) {
  const sorted = values.slice().sort((a, b) => a - b)
  return {
    median: sorted[Math.floor(sorted.length / 2)],
    p95: sorted[Math.floor(sorted.length * 0.95)],
    max: sorted.at(-1),
  }
}

// Observe the coarse front before injecting any noise. Independently measure
// the RMS cover change across nearby directions (roughly 0.7 degree).
function structure(field) {
  let squared = 0,
    area = 0
  for (let j = 1; j < height - 1; j++) {
    const weight = Math.sin((Math.PI * j) / (height - 1))
    for (let i = 0; i < width; i++) {
      squared += weight * field.data[(j * width + i) * stride + 8] ** 2
      area += weight
    }
  }
  const { at } = weather(field)
  let detail = 0,
    cover = 0
  for (let i = 0; i < siteCount; i++) {
    const [x, y, z] = direction(i),
      a = at(x, y, z)
    const b = at(0.999928 * x + 0.011999712 * z, y, 0.999928 * z - 0.011999712 * x)
    detail += (a.cover - b.cover) ** 2
    cover += a.cover
  }
  return [Math.sqrt(squared / area), Math.sqrt(detail / siteCount), cover / siteCount]
}

export function experiment(settings, tick) {
  const report = { settings, tick, node: process.version, cpu: cpus()[0].model }
  for (const mode of ['analytic', 'fluid']) {
    const run = createFlow(settings)
    const start = performance.now(),
      first = run(mode, tick)
    const firstMs = performance.now() - start
    const cold = [],
      parcel = [],
      image = [],
      steady = []
    for (let i = 0; i < 12; i++) {
      const t = performance.now(),
        f = createFlow(settings)(mode, 1000000 + i * 7)
      const u = performance.now()
      weather(f).sites()
      const v = performance.now()
      globe(f, 320)
      const end = performance.now()
      if (i > 1) {
        cold.push(u - t)
        parcel.push(v - u)
        image.push(end - v)
      }
    }
    const blocks = []
    const change = { boundary: [], ordinary: [] }
    let previous
    let sum = [0, 0, 0],
      maxSteps = 0
    for (let i = 0; i < 2048; i++) {
      const t = performance.now(),
        field = run(mode, i)
      const elapsed = performance.now() - t
      if (i > 0) {
        steady.push(elapsed)
        maxSteps = Math.max(maxSteps, field.steps)
        let total = 0
        for (let k = 8; k < field.data.length; k += stride) total += Math.abs(field.data[k] - previous[k])
        change[i % 24 === 0 ? 'boundary' : 'ordinary'].push(total / (width * height))
      }
      previous = field.data
      if (i % 8 === 0) structure(field).forEach((x, k) => (sum[k] += x / 32))
      if (i % 256 === 255) {
        blocks.push({ end: i, frontRMS: sum[0], detailRMS: sum[1], meanCover: sum[2] })
        sum = [0, 0, 0]
      }
    }
    const again = run(mode, tick)
    if (!first.data.every((x, i) => Object.is(x, again.data[i]))) throw Error('Replay mismatch')
    report[mode] = {
      firstMs,
      seekMs: times(cold),
      fieldMs: times(steady),
      sitesMs: times(parcel),
      globe320Ms: times(image),
      maxSteps,
      frontChangeAtBoundary: times(change.boundary),
      frontChangeOther: times(change.ordinary),
      blocks,
    }
    console.log(mode, report[mode])
  }
  return report
}
