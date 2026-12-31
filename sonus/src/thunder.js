import { clip, random, RATE } from '../../acoustics/dsp.js'

// A short bipolar pressure pulse followed by scattered, progressively
// softer copies. Randomize the widths to avoid a pitched or periodic tail.
function shock(samples, rng, strength) {
  for (let k = 0; k < 85; k++) {
    const lag = k === 0 ? 0 : 0.87 * rng() ** 1.35
    const width = (0.004 + 0.011 * rng() + 0.021 * lag) * RATE
    const edge = (k === 0 ? 0.0007 : 0.0016 + 0.006 * lag) * RATE
    const level = strength * (k === 0 ? 1 : (0.12 + 0.45 * rng()) * Math.exp(-4.3 * lag))
    const start = Math.round(lag * RATE)
    const count = Math.ceil(width + 2 * edge)
    for (let i = 0; i <= count; i++) {
      const taper = Math.min(1, i / edge, (count - i) / edge)
      samples[start + i] += level * taper * taper * (3 - 2 * taper) * (1 - (2 * i) / count)
    }
  }
}

// Fixed spatial sampling budget. The centreline rises from its base or
// crosses the sky. Sound travel belongs entirely to the acoustic renderer.
export function thunder(p) {
  const rng = random(p.seed)
  const angle = (p.incline * Math.PI) / 180
  const horizontal = p.extent * Math.cos(angle)
  const rise = p.extent * Math.sin(angle)
  const offset = (0.16 + rng() * 0.24) * horizontal * Math.cos(angle)
  const bends = Math.ceil(p.extent / 340) + 2
  const knots = Array.from({ length: bends + 1 }, (_, i) => {
    const t = i / bends
    const rough = Math.min(160, 0.07 * p.extent) * Math.sin(Math.PI * t)
    return {
      x: t * horizontal - offset + rough * (2 * rng() - 1),
      y: Math.max(0, p.altitude + t * rise + rough * (rng() - 0.5)),
      z: rough * rng(),
      // A high-energy stretch can be far from the listener. Weight the
      // emitter here so changing the medium never moves this feature.
      power: (0.3 + 1.6 * rng() ** 2) * (0.15 + 1.8 * Math.exp(-35 * (t - p.focus / 100) ** 2)),
    }
  })
  const events = []
  function segment(a, b, count, label, weight) {
    for (let i = 0; i < count; i++) {
      const u = (i + 0.15 + 0.7 * rng()) / count
      const at = (key) => a[key] + u * (b[key] - a[key])
      const e = clip(0.6, 0.95, label, 110, at('x'), at('z'))
      e.y = at('y')
      e.smoothAttack = true
      shock(e.samples, rng, weight * at('power') * (0.45 + rng()))
      events.push(e)
    }
  }
  const steps = Math.ceil(Math.min(176, p.extent / 18) / bends)
  for (let i = 0; i < bends; i++) {
    const a = knots[i]
    segment(a, knots[i + 1], steps, 'Channel ' + (i + 1), 1)
    if (i && p.extent >= 500 && rng() < 0.4) {
      const length = Math.min(550, p.extent * 0.2) * (0.4 + 0.6 * rng())
      segment(a, {
        x: a.x + length * (rng() < 0.5 ? -1 : 1),
        y: Math.max(0, a.y + length * (rng() - 0.5)),
        z: a.z + length * rng(),
        power: a.power * 0.6,
      }, steps, 'Fork ' + i, 0.48)
    }
  }
  return events
}
