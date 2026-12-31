import { mixer, makeMix } from '../../acoustics/mixer.js'
import { scenes } from './scenes.js'
import { createEngine } from './nature.js'
import { clip, fade, random, clamp, fft, windowFn, TAU, RATE, N, HOP, DURATION } from '../../acoustics/dsp.js'
import { thunder } from './thunder.js'
import { spectra } from './spectra.js'

const nature = mixer(
  'Environment mixer',
  [
    ['original', 'Wind', 300],
    ['open', 'Open wind', 350],
    ['mountain', 'Mountain wind', 430],
    ['forest', 'Forest wind', 800],
    ['swell', 'Swell', 200],
    ['breakers', 'Breakers', 650],
    ['distant', 'Distant rain', 1200],
    ['drops', 'Drops', 1000],
    ['plinks', 'Water plinks', 1400],
    ['heavy', 'Heavy drops', 650],
    ['leaves', 'Leaves', 1500],
    ['tent', 'Tent', 220],
    ['roof', 'Roof', 160],
    ['metal', 'Metal', 1200],
    ['thunder', 'Thunder', 110],
  ],
  [
    ['strength', 'Weather strength', '', 0.05, 1, 0.01, 0.25],
    ['spacing', 'Wave interval', 's', 4, 12, 0.5, 6.5],
    ['swing', 'Weather variation', '', 0, 2, 0.1, 1.4],
    ['distance', 'Thunder distance', 'log₂ km', -2, 4, 0.1, 2],
    ['strikes', 'Lightning rate', 'log₂ /min', -1, 3, 0.1, 1],
    ['power', 'Strike power', '', 0.1, 1, 0.05, 0.5],
    ['brightness', 'Brightness', '', -1, 1, 0.05, -0.25],
    ['pace', 'Pace', 'log₂ ×', -1, 1, 0.1, 0],
    ['width', 'Stereo width', '', 0, 1, 0.05, 1],
  ],
  scenes,
)
const mix = makeMix(nature, createEngine)
export const sources = {
  nature,
  surf: {
    name: 'Surf · peeling breakers',
    fields: [
      ['swell', 'Swell height', 'm', 0.5, 5, 0.1, 2.4],
      ['period', 'Crest interval', 's', 4, 12, 0.5, 7],
      ['angle', 'Peel angle', '°', -40, 40, 1, 15],
    ],
  },
  rain: {
    name: 'Rain · water drops',
    fields: [['drops', 'Drop rate', '/s', 5, 180, 5, 55]],
    hint: 'This sends a water rain signal through the selected medium as a transmission experiment.',
    hints: {
      air: '',
      mars: 'A transmission experiment only. Present-day Mars has too little surface pressure for sustained liquid water rain.',
    },
  },
  drizzle: {
    name: 'Rain · methane drops',
    fields: [['drops', 'Drop rate', '/s', 5, 180, 5, 20]],
    hint: 'Synthetic methane impacts. The tone and decay of each drop are illustrative.',
    hints: {
      titan: 'Methane rain reaches Titan’s surface. The soft impacts here are a sound design choice.',
    },
  },
  hail: {
    name: 'Hail · ammonia and water',
    fields: [['collisions', 'Mean collision rate', '/s', 1, 16, 1, 5]],
    hint: 'An imagined sound for collisions between slushy hailstones in a storm cloud.',
    hints: {
      jupiter:
        'Inside a Jovian storm, ammonia and water may form slushy hail. Listen for simulated midair collisions.',
    },
  },
  wind: { name: 'Wind · gusts', fields: [['gust', 'Gust interval', 's', 1, 8, 0.5, 4]] },
  thunder: {
    name: 'Thunder · channel',
    fields: [
      ['extent', 'Channel length', 'm', 20, 5000, 10, 2400],
      ['altitude', 'Base height', 'm', 0, 2500, 10, 0],
      ['incline', 'Tilt above horizon', '°', 0, 90, 1, 78],
      ['focus', 'Strong section', '%', 0, 100, 1, 15],
    ],
    optional: ['altitude', 'incline', 'focus'],
    hint: 'One flash lights the whole channel. Nearby segments arrive first. Move Strong section along the bolt to shift the loudest rumble.',
  },
  pulse: { name: 'Probe · pulse train', fields: [['frequency', 'Frequency', 'Hz', 100, 9500, 50, 2000]] },
  sweep: { name: 'Probe · log sweep', fields: [] },
}
const bands = {}
function profile(kind, level) {
  const key = kind + level
  if (bands[key]) return bands[key]
  // Interpolate measured log-band dB values onto the synthesis bins.
  const data = spectra[kind][level]
  const v = Float64Array.from({ length: HOP }, (_, k) => {
    const f = (k * RATE) / N
    const x = clamp((Math.log(Math.max(1, f) / 50) * 32) / Math.log(300) - 0.5, 0, 30.99999)
    const j = Math.floor(x),
      db = data[j] + (x - j) * (data[j + 1] - data[j])
    return Math.min(1, (f / 55) ** 2) * 10 ** (db / 20)
  })
  const scale = N / Math.sqrt(2 * v.reduce((s, x) => s + x * x, 0))
  return (bands[key] = v.map((x) => x * scale))
}
function noise(e, kind, rng, envelope, tilt = 0) {
  const re = new Float64Array(N),
    im = new Float64Array(N)
  for (let i = -HOP; i < e.samples.length; i += HOP) {
    const t = (i + HOP) / RATE
    const level = Math.max(0, envelope(t))
    const bins = profile(kind, clamp(Math.round(2 + 6 * level), 0, 9))
    re.fill(0)
    im.fill(0)
    for (let k = 1; k < HOP; k++) {
      const phase = TAU * rng(),
        power = bins[k] * level * (1 + k / 28) ** tilt
      re[k] = re[N - k] = power * Math.cos(phase)
      im[k] = power * Math.sin(phase)
      im[N - k] = -im[k]
    }
    fft(re, im, true)
    for (let j = Math.max(0, -i); j < N && i + j < e.samples.length; j++)
      e.samples[i + j] += re[j] * windowFn[j]
  }
  fade(e.samples, 0.03)
  return e
}
function surf(p, rng) {
  // A reduced Beach transect. Offshore offsets are measured from the waterline.
  const out = []
  const stages = [
    ['Outer bar', 96, 0, 4.2, 190, -0.45],
    ['Inner bar', 43, 6.2, 3.7, 430, -0.1],
    ['Shore break', 10, 11, 2.1, 810, 0.15],
    ['Swash', 0, 13.1, 3.5, 2100, 0.47],
  ]
  for (let crest = -4; crest < 4; crest++) {
    const at = 0.55 + crest * p.period + (rng() - 0.5) * 0.28
    const height = p.swell * (0.58 + 0.32 * rng() + 0.19 * Math.cos(crest * 2.3))
    for (let k = 0; k < stages.length; k++) {
      const [label, z, lag, length, hz, tilt] = stages[k]
      if (k === 0 && height < 1.25) continue
      for (let x = -48; x <= 48; x += 16) {
        const t = at + lag + (x * Math.sin((p.angle * Math.PI) / 180)) / 11 + 0.12 * rng()
        if (t > DURATION - 0.08 || t + length <= 0) continue
        const start = Math.max(t, 0),
          amplitude = height * (0.85 + 0.3 * rng()) * [0.46, 1, 0.63, 0.2][k]
        const e = clip(start, Math.min(t + length, DURATION) - start, label, hz, x, z)
        noise(
          e,
          'waves',
          rng,
          (s) => {
            const u = clamp((s + start - t) / length, 0, 1)
            const crash = (1 - Math.exp(-u * (k === 3 ? 6 : 42))) * Math.exp(-u * 5)
            const bore = Math.sin(Math.PI * u) ** 2
            return amplitude * (crash + 0.28 * bore) * (0.85 + 0.15 * rng())
          },
          tilt - 0.08 * height,
        )
        out.push(e)
      }
    }
  }
  return out
}

// Sonify the proposed Jovian mushball cycle with clustered midair impacts.
// A seeded gust sets both the wind envelope and the local collision rate.
function storm(p, rng) {
  const phase = rng() * TAU
  const gust = (t) => 1 + 0.8 * Math.sin(phase + (TAU * t) / 4)
  const out = [noise(clip(0, DURATION, 'Updraft', 180), 'wind', rng, (t) => 0.085 * gust(t), -0.6)]
  const rate = 1.8 * p.collisions
  for (let t = 0; t < DURATION - 0.12; ) {
    t += -Math.log(1 - rng()) / rate
    if (t >= DURATION - 0.12 || 1.8 * rng() > gust(t)) continue
    const hz = 160 + 900 * rng() ** 2
    const event = clip(t, 0.12, 'Hail collision', hz, 32 * (rng() - 0.5), 24 * rng())
    const strength = 0.5 + rng()
    for (let i = 0; i < event.samples.length; i++) {
      const u = i / RATE
      const thud = Math.sin(TAU * hz * u) * Math.exp(-65 * u)
      const crack = (rng() - 0.5) * Math.exp(-280 * u)
      event.samples[i] = strength * (thud + crack)
    }
    out.push(event)
  }
  return out
}

export function generate(p) {
  if (p.source === 'nature') return mix(p)
  const rng = random(p.seed)
  if (p.source === 'surf') return surf(p, rng)
  if (p.source === 'wind') {
    const phase = rng() * TAU
    return [
      noise(
        clip(0, DURATION, 'Wind', 250),
        'wind',
        rng,
        (t) =>
          0.55 +
          0.26 * Math.sin(phase + (TAU * t) / p.gust) +
          0.14 * Math.sin(1.63 * t + phase) +
          0.1 * rng(),
      ),
    ]
  }
  if (p.source === 'hail') return storm(p, rng)
  if (p.source === 'rain' || p.source === 'drizzle') {
    const methane = p.source === 'drizzle'
    const e = noise(
      methane ? clip(0, DURATION, 'Methane rain', 1500) : clip(0, DURATION, 'Rain', 3000),
      'rain',
      rng,
      (t) => (0.24 + 0.1 * rng() + 0.1 * Math.cos(1.4 * t)) * Math.sqrt(p.drops / 55),
      methane ? -0.7 : 0,
    )
    for (let s = 0; s < e.samples.length; s += Math.ceil((-Math.log(1 - rng()) * RATE) / p.drops) + 1) {
      const freq = (500 + 5000 * rng()) * (methane ? 0.5 : 1),
        a = 0.3 + 2 * rng() ** 4
      for (let n = 0; n < (methane ? 1800 : 900) && n + s < e.samples.length; n++) {
        const t = n / RATE
        e.samples[s + n] +=
          a *
          Math.exp((methane ? -80 : -155) * t) *
          (Math.sin(TAU * freq * t * (1 + 4 * t)) + 0.5 * (rng() - 0.5))
      }
    }
    fade(e.samples, 0.15)
    return [e]
  }
  if (p.source === 'thunder') return thunder(p)
  const sweep = p.source === 'sweep'
  return Array.from({ length: sweep ? 2 : 8 }, (_, k) => {
    const e = clip(
      0.4 + k * (sweep ? 5.6 : 1.45),
      sweep ? 4.8 : 0.21,
      sweep ? 'Sweep' : 'Pulse',
      sweep ? 1000 : p.frequency,
    )
    let phase = 0
    for (let n = 0; n < e.samples.length; n++) {
      const u = n / e.samples.length
      phase += (TAU * (sweep ? 70 * (9500 / 70) ** u : p.frequency)) / RATE
      e.samples[n] = Math.sin(phase) * (sweep ? 1 : Math.exp(-3 * u))
    }
    fade(e.samples, sweep ? 0.1 : 0.004)
    return e
  })
}

export const presets = {
  'After the rain': ['nature', 'air', 1],
  'Peeling surf': ['surf', 'air', 85],
  'Earth rain': ['rain', 'air', 8],
  'Martian wind': ['wind', 'mars', 8],
  'Titan rain': ['drizzle', 'titan', 8],
  'Jupiter hail': ['hail', 'jupiter', 25],
  'Short bolt': ['thunder', 'air', 460, { extent: 120 }],
  'In-cloud roll': ['thunder', 'air', 460, { extent: 4600, altitude: 900, incline: 4, focus: 74 }],
  'Distant thunder': ['thunder', 'air', 460],
  'Ocean sweep': ['sweep', 'sea', 800, { depth: 220 }],
  'Methane pulse': ['pulse', 'methane', 800],
  'Ammonia pulse': ['pulse', 'ammonia', 800],
  'Deep sea pulse': ['pulse', 'deep', 800],
  'Canyon pulse': ['pulse', 'air', 35, { echo: 58, second: 95, slope: 18, tilt: -12 }],
}
