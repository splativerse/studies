import { reflections, reflect } from './echo.js'
import { RATE, DURATION, N, HOP, windowFn, fft, peak, fade } from './dsp.js'
import { channel, path, media } from './physics.js'
import { headCue, addHead, HEAD_TAIL } from './head.js'

// A zero-phase filter can leave a nonzero first sample when its pre-ring
// is cut at the arrival. Ease in the filtered pressure over two milliseconds.
const attack = Float64Array.from({ length: RATE * 0.002 }, (_, i) => {
  const t = i / (RATE * 0.002)
  return t * t * (3 - 2 * t)
})

function add(stereo, samples, start, pan, gain) {
  const a = gain * Math.sqrt(1 - pan),
    b = gain * Math.sqrt(1 + pan)
  const end = Math.min(samples.length, stereo[0].length - start)
  for (let n = 0; n < end; n++) {
    stereo[0][start + n] += samples[n] * a
    stereo[1][start + n] += samples[n] * b
  }
}

export function eventDistance(p, e) {
  return Math.hypot(p.range + e.z, e.x, e.y ?? 0)
}

export function eventHead(p, e, distance) {
  // Existing stereo mixes play through virtual speakers at ±30°.
  const stereo = e.side != null
  const cue = stereo
    ? headCue(p, e.side - 0.5, Math.sqrt(0.75))
    : headCue(p, e.x / distance, (p.range + e.z) / distance)
  return { ...cue, gain: (stereo ? 0.5 : 1) / distance }
}

// Apply loss in overlapping sine-windowed frames. Squared windows sum to unity.
// Apply travel time to the complete band, keeping the sample rate and pitch fixed.
function propagate(c, target, event, p, echoFeed) {
  const d = event.distance,
    pan = event.side == null ? event.x / d : 2 * event.side - 1
  const gain = (event.side == null ? 1 : Math.SQRT1_2) / d
  const arrival = (speed) => Math.round(RATE * (event.start + d / speed))
  const delays = [arrival(c.speed)]
  if (c.highSpeed) delays.push(arrival(c.highSpeed))
  const first = Math.min(...delays)
  const mono = p.binaural && new Float32Array(event.samples.length + Math.max(...delays) - first)
  const filters = [new Float64Array(N)]
  if (c.highSpeed) filters.push(new Float64Array(N))
  for (let i = 0; i < N; i++) {
    const f = (Math.min(i, N - i) * RATE) / N
    const k = c.highSpeed && f >= 240 ? 1 : 0
    filters[k][i] = 10 ** ((-c.absorption(f) * (d - 1)) / 20)
  }
  const re = new Float64Array(N),
    im = new Float64Array(N)
  const a = new Float64Array(N),
    b = new Float64Array(N)
  for (let base = -HOP; base < event.samples.length; base += HOP) {
    for (let n = 0; n < N; n++) re[n] = (event.samples[base + n] || 0) * windowFn[n]
    im.fill(0)
    fft(re, im)
    for (let k = 0; k < filters.length; k++) {
      const delay = delays[k]
      const filter = filters[k]
      for (let i = 0; i < N; i++) {
        a[i] = re[i] * filter[i]
        b[i] = im[i] * filter[i]
      }
      fft(a, b, true)
      const l = gain * Math.sqrt(1 - pan),
        r = gain * Math.sqrt(1 + pan)
      for (let i = Math.max(-base, 0); i < N && base + i < event.samples.length; i++) {
        const index = base + i, j = index + delay
        let y = a[i] * windowFn[i]
        if (event.smoothAttack && index < attack.length) y *= attack[index]
        if (mono) mono[j - first] += y
        else {
          target[0][j] += l * y
          target[1][j] += r * y
        }
      }
    }
  }
  if (mono) {
    const cue = eventHead(p, event, d)
    addHead(target, mono, first, cue.gain, cue)
    for (let i = 0; i < mono.length; i++) echoFeed[first + i] += cue.gain * mono[i]
  }
}
export function prepare(events, p) {
  const c = channel(p)
  let duration = DURATION
  const paths = events.map((e) => {
    const distance = eventDistance(p, e)
    const end = e.start + e.samples.length / RATE
    duration = Math.max(duration, end + (c ? distance / c.speed : 0))
    return { ...e, distance }
  })
  const length = Math.ceil(duration * RATE) + 1 + (p.binaural ? HEAD_TAIL : 0)
  const echoFeed = p.binaural ? new Float32Array(length - HEAD_TAIL) : null
  const stereo = () => [new Float32Array(length), new Float32Array(length)]
  const source = [new Float32Array(RATE * DURATION), new Float32Array(RATE * DURATION)],
    direct = stereo()
  const log = []
  for (const e of paths) {
    const { distance, start, hz, label, x, z } = e
    if (e.side == null) add(source, e.samples, Math.round(start * RATE), x / Math.hypot(30 + z, x, e.y ?? 0), 1)
    else source[e.side].set(e.samples)
    if (c) propagate(c, direct, e, p, echoFeed)
    for (const marker of e.markers ?? [{ label, hz, start, duration: e.samples.length / RATE }]) {
      const a = path(c, distance, marker.hz)
      log.push({
        ...marker,
        x,
        y: e.y,
        z,
        distance,
        arrival: a ? marker.start + a.time : null,
        lossDB: a?.loss ?? null,
      })
    }
  }
  return { source, direct, echoFeed, stereo: events[0]?.side != null, log: log.sort((a, b) => a.start - b.start) }
}
function finish(prepared, p) {
  const rays = reflections(p, channel(p))
  // Never normalize or transfer buffers that belong to the worker cache.
  const source = prepared.source.map((x) => x.slice())
  const listener = rays.length
    ? reflect(prepared.direct, rays, p, prepared.echoFeed)
    : prepared.direct.map((x) => x.slice())
  const sourcePeak = Math.max(...source.map(peak)),
    received = Math.max(...listener.map(peak))
  const scale = 0.86 / Math.max(prepared.stereo ? 1 : 1e-10, sourcePeak, received)
  for (const buffer of [...source, ...listener]) {
    for (let i = 0; i < buffer.length; i++) buffer[i] *= scale
    fade(buffer, 0.006)
  }
  const boost = received > 0 ? Math.min(1e5, sourcePeak / received) : 1
  return {
    source,
    listener,
    duration: listener[0].length / RATE,
    boost,
    rays,
    log: prepared.log,
    sourceMap: spectrum(source, listener[0].length),
    listenerMap: spectrum(listener),
  }
}

// Stereo power, log-frequency buckets, absolute dB relative to full scale.
export function spectrum([left, right], span = left.length) {
  const cols = 640,
    rows = 120,
    db = new Float32Array(cols * rows)
  const re = new Float64Array(N),
    im = new Float64Array(N)
  const pow = new Float64Array(HOP + 1)
  for (let col = 0; col < cols; col++) {
    const pos = Math.floor(((col + 0.5) * span) / cols) - HOP
    pow.fill(0)
    for (const side of [left, right]) {
      for (let i = 0; i < N; i++) re[i] = (side[i + pos] || 0) * windowFn[i]
      im.fill(0)
      fft(re, im)
      for (let i = 0; i <= HOP; i++) pow[i] += re[i] * re[i] + im[i] * im[i]
    }
    let prev = 1
    for (let j = 0; j < rows; j++) {
      const bin = Math.min(HOP, Math.max(1, Math.round((40 * 250 ** (j / (rows - 1)) * N) / RATE)))
      let power = 0
      for (let k = Math.min(bin, prev + 1); k <= bin; k++) power = Math.max(power, pow[k])
      db[(rows - 1 - j) * cols + col] = 10 * Math.log10(1e-24 + (power * 4) / (N * N))
      prev = bin
    }
  }
  return { cols, rows, db }
}

export function render(events, p) {
  return finish(prepare(events, p), p)
}

// Keep just one take. Wall controls require no new source or propagation pass.
export function renderer(generate, sources) {
  let events, key, prepared, pathKey
  return (p) => {
    const next = JSON.stringify([p.seed, p.source, ...sources[p.source].fields.map(([k]) => p[k])])
    if (key !== next) {
      events = generate(p)
      key = next
      prepared = null
    }
    const propagation = JSON.stringify([
      p.medium, p.range, p.binaural, p.yaw, p.radius, ...media[p.medium].fields.map(([k]) => p[k]),
    ])
    if (!prepared || pathKey !== propagation) {
      prepared = prepare(events, p)
      pathKey = propagation
    }
    return finish(prepared, p)
  }
}
