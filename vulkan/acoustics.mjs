import * as sonus from '../sonus/src/sources.js'
import * as animalia from '../animalia/src/sources.js'
import { recipe, loadRecipe } from '../acoustics/recipe.js'
import { prepare, spectrum, eventDistance, eventHead } from '../acoustics/render.js'
import { HEAD_TAIL } from '../acoustics/head.js'
import { channel } from '../acoustics/physics.js'
import { reflect, reflections } from '../acoustics/echo.js'
import { peak, fade, N, RATE, HOP } from '../acoustics/dsp.js'
import { wav } from '../acoustics/wav.js'

const studies = { sonus, animalia }
export const catalogs = { sonus: Object.keys(sonus.presets), animalia: Object.keys(animalia.presets) }
export function params(name, preset) {
  const { sources, presets } = studies[name]
  const [source, medium, range, extra] = presets[preset]
  return { ...recipe(sources, source, medium), range, ...extra }
}
export function acoustics(name, preset, parameters) {
  const { sources, generate } = studies[name]
  const p = loadRecipe({ study: name, version: 1, parameters }, name, sources)
  const events = generate(p),
    c = channel(p)
  const { source, direct, stereo, echoFeed } = prepare(events, p)
  const length = direct[0].length
  const frames = c ? events.reduce((n, e) => n + 1 + Math.ceil(e.samples.length / HOP), 0) : 0
  const values = new Float32Array(length * (p.binaural ? 3 : 2))
  direct.forEach((a, i) => values.set(a, length * i))
  if (echoFeed) values.set(echoFeed, length * 2)
  const stride = p.binaural ? 11 : 8
  let offset = 3 + HOP + stride * frames
  const data = new Float32Array(offset + events.reduce((n, e) => n + e.samples.length, 0))
  if (data.length > 2 ** 24) throw Error('Audio frame offsets exceed float32 precision')
  data.set([length, (p.binaural ? -1 : 1) * (c?.highSpeed ? 2 : 1)])
  if (c) {
    for (let i = 0; i <= HOP; i++) data[2 + i] = c.absorption((i * RATE) / N)
    let j = 3 + HOP
    for (const e of events) {
      const d = eventDistance(p, e),
        pan = e.side == null ? e.x / d : 2 * e.side - 1
      const gain = (e.side == null ? 1 : Math.SQRT1_2) / d
      const cue = p.binaural && eventHead(p, e, d)
      const ears = cue
        ? [cue.gain, cue.near, cue.delay, cue.pole, cue.treble]
        : [gain * Math.sqrt(1 - pan), gain * Math.sqrt(1 + pan)]
      const delay = (speed) => Math.round(RATE * (e.start + d / speed))
      data.set(e.samples, offset)
      for (let base = -HOP; base < e.samples.length; base += HOP) {
        data.set(
          [
            base,
            offset,
            e.smoothAttack ? -e.samples.length : e.samples.length,
            d,
            delay(c.speed),
            c.highSpeed ? delay(c.highSpeed) : 0,
            ...ears,
          ],
          j,
        )
        j += stride
      }
      offset += e.samples.length
    }
  }
  // Freeze one gain for both WAVs so a quieter shader stays quieter.
  const rays = reflections(p, c)
  const gain = 0.86 / Math.max(stereo ? 1 : 1e-10, ...source.map(peak), ...reflect(direct, rays, p, echoFeed).map(peak))
  return {
    version: p.binaural || events.some((e) => e.smoothAttack) ? 2 : 1,
    kernel: 'acoustics',
    data,
    values,
    scratch: values.length,
    local: 256,
    passes: [frames * 256, values.length],
    stats: { frames, events: events.length, gain, rate: RATE },
  }
}
export function monitor(t, values) {
  const p = t.parameters,
    n = values.length / (p.binaural ? 3 : 2)
  const feed = p.binaural ? values.subarray(2 * n, 3 * n - HEAD_TAIL) : null
  const stereo = reflect([values.slice(0, n), values.slice(n, 2 * n)], reflections(p, channel(p)), p, feed)
  for (const a of stereo) {
    for (let i = 0; i < a.length; i++) a[i] *= t.stats.gain
    fade(a, 0.006)
  }
  const { cols, rows, db } = spectrum(stereo)
  const rgb = new Float32Array(db.length * 3)
  db.forEach((v, i) => {
    const a = Math.max(0, Math.min(1, (v + 115) / 85))
    rgb.set([1.8 * a * a, a ** 3, 0.12 + 1.5 * a - 1.3 * a * a], 3 * i)
  })
  return { rgb, w: cols, h: rows, wav: Buffer.from(wav(stereo)) }
}
