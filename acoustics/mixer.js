import { RATE, DURATION, random } from './dsp.js'

// Each fader uses the original 0–1 amplitude. Mute and solo bits follow layer order.
export function mixer(name, layers, settings, scenes) {
  const mask = 2 ** layers.length - 1
  const first = scenes['After the rain']
  const fields = [
    ...settings.map(([k, title, unit, min, max, step, value]) => [
      k,
      title,
      unit,
      min,
      max,
      step,
      first[k] ?? value,
    ]),
    ...layers.map(([key, label]) => [key, label, '', 0, 1, 0.01, first[key] ?? 0]),
    ['muted', 'Muted layers', '', 0, mask, 1, 0],
    ['solo', 'Solo layers', '', 0, mask, 1, 0],
  ]
  const mixes = {}
  for (const [title, values] of Object.entries(scenes)) {
    mixes[title] = Object.fromEntries(settings.map(([k, , , , , , v]) => [k, values[k] ?? v]))
    for (const [key] of layers) mixes[title][key] = values[key] ?? 0
  }
  return { name, layers, settings, fields, mixes }
}

// Run the original generators at 48 kHz. A windowed half-band sinc suppresses
// aliasing when converting to the study rate, with no shift in call timing.
const kernel = Array.from({ length: 48 }, (_, i) => {
  const n = i * 2 - 47
  return [
    n,
    (Math.sin((Math.PI * n) / 2) / (Math.PI * n)) *
      (0.42 + 0.5 * Math.cos((Math.PI * n) / 48) + 0.08 * Math.cos((Math.PI * n) / 24)),
  ]
})
function decimate(input) {
  const out = new Float32Array(input.length / 2)
  for (let i = 0; i < out.length; i++) {
    let sum = input[i * 2] * 0.5
    for (let j = 0; j < kernel.length; j++) {
      const k = i * 2 + kernel[j][0]
      if (k >= 0 && k < input.length) sum += input[k] * kernel[j][1]
    }
    out[i] = sum
  }
  return out
}

function stem(createEngine, seed, [id, label, hz], params) {
  const rate = RATE * 2
  const engine = createEngine(random(seed), rate, id)
  Object.assign(engine.params, params)
  const channels = [new Float32Array(DURATION * rate), new Float32Array(DURATION * rate)]
  const markers = []
  let offset = 0
  engine.onCall = (wait, length, pitch) => {
    const start = offset / rate + wait
    if (start < DURATION)
      markers.push({ start, label, hz: pitch, duration: Math.min(length, DURATION - start) })
  }
  while (offset < channels[0].length) {
    const block = engine.next()
    channels.forEach((y, i) => y.set(block[i].subarray(0, y.length - offset), offset))
    offset += block[0].length
  }
  if (!markers.length) markers.push({ start: 0, label, hz, duration: DURATION })
  return { channels: channels.map(decimate), markers }
}

// One cached stereo take per layer. A gain change never redraws a bird's
// phrase or the position of a drop, even after removing and restoring a layer.
export function makeMix(source, createEngine) {
  const cache = new Map()
  return (p) => {
    const params = Object.fromEntries(source.settings.map(([key]) => [key, p[key]]))
    for (const key of ['pace', 'distance', 'strikes']) if (key in params) params[key] = 2 ** params[key]
    const key = JSON.stringify([p.seed, params])
    const markers = []
    const stereo = [0, 1].map((side) => ({
      start: 0,
      x: 0,
      z: 0,
      side,
      samples: new Float32Array(RATE * DURATION),
    }))
    source.layers.forEach((layer, i) => {
      const id = layer[0]
      const bit = 1 << i
      if (!p[id] || p.muted & bit || (p.solo && !(p.solo & bit))) return
      if (cache.get(id)?.key !== key) {
        const seed = p.seed ^ Math.imul(i + 1, 0x9e3779b9)
        cache.set(id, { key, ...stem(createEngine, seed, layer, params) })
      }
      const take = cache.get(id)
      markers.push(...take.markers)
      const gain = p[id] / 0.25
      take.channels.forEach((x, ch) => {
        const y = stereo[ch].samples
        for (let j = 0; j < x.length; j++) y[j] += x[j] * gain
      })
    })
    stereo[0].markers = markers
    stereo[1].markers = []
    return stereo
  }
}
