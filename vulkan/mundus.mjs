import { experiment, preset, worlds } from '../mundus/src/model.js'
import { width, height, stride, seconds, gridPoint } from '../atmos/src/flow.js'
import { weather } from '../atmos/src/weather.js'

export const catalogs = { mundus: Object.keys(worlds) }
export const params = (_, name) => preset(name)

export function mundus(name, _, p) {
  const { field } = experiment(p).frame()[1]
  const count = width * height
  const data = new Float32Array(5 + count * 9)
  data.set([width, height, seconds / (p.radiusKm * 1000), p.upperMS, field.upper ? p.coupling : 0])
  const lower = weather(field),
    w = {}
  for (let i = 0; i < count; i++) {
    const d = gridPoint(i),
      k = 5 + 9 * i
    lower.at(...d, w)
    data.set(d, k)
    data.set(field.data.subarray(i * stride, i * stride + 3), k + 3)
    data.set([w.cover, w.tower, w.rh], k + 6)
  }
  // An absent upper level produces no transfer.
  const values = new Float32Array(count * 2)
  if (field.upper)
    for (let i = 0; i < count; i++) {
      values[2 * i] = field.upper.data[5 * i + 3]
      values[2 * i + 1] = field.upper.data[5 * i + 4]
    }
  return { kernel: name, data, values, scratch: 1, passes: [count], stats: { width, height } }
}
export function preview(values) {
  const rgb = new Float32Array(width * height * 3)
  for (let i = 0; i < width * height; i++) {
    const p = ((height - 1 - Math.floor(i / width)) * width + (i % width)) * 3
    rgb.set([values[2 * i], values[2 * i + 1], values[2 * i + 1]], p)
  }
  return { rgb, w: width, h: height }
}
