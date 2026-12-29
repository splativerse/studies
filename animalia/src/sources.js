import { mixer, makeMix } from '../../acoustics/mixer.js'
import { scenes } from './scenes.js'
import { createEngine } from './nature.js'
import { clip, fade, random, TAU, RATE, DURATION } from '../../acoustics/dsp.js'
import { calls } from './calls.js'
const names = {
  gull: 'Bird · gull',
  raven: 'Bird · raven',
  pigeon: 'Bird · wood pigeon',
  cricket: 'Insect · cricket',
  toad: 'Amphibian · midwife toad',
  whale: 'Mammal · whale',
}
const nature = mixer(
  'Animal mixer',
  [
    ['blackbirds', 'Blackbirds', 2200],
    ['cuckoo', 'Cuckoo', 700],
    ['pigeon', 'Wood pigeon', 400],
    ['woodpecker', 'Woodpecker', 900],
    ['loon', 'Loon', 900],
    ['owl', 'Tawny owl', 650],
    ['raven', 'Raven', 500],
    ['gulls', 'Gulls', 1200],
    ['crickets', 'Crickets', 4000],
    ['frogs', 'Frogs', 750],
    ['toads', 'Midwife toads', 1200],
    ['wolves', 'Wolves', 400],
    ['cowbells', 'Cowbells', 450],
    ['bees', 'Bumblebee', 180],
    ['whales', 'Whales', 350],
  ],
  [
    ['hoot', 'Owl pitch', 'st', -12, 6, 1, -6],
    ['brightness', 'Brightness', '', -1, 1, 0.05, -0.25],
    ['pace', 'Pace', 'log₂ ×', -1, 1, 0.1, 0],
    ['width', 'Stereo width', '', 0, 1, 0.05, 1],
  ],
  scenes,
)
const mix = makeMix(nature, createEngine)
export const sources = {
  nature,
  ...Object.fromEntries(
    Object.entries(names).map(([id, name]) => [
      id,
      {
        name,
        fields: [
          ['interval', 'Call interval', 's', 0.5, 5, 0.1, id === 'whale' ? 3 : 1.6],
          ['shift', 'Pitch shift', 'st', -12, 12, 1, 0],
          ['count', 'Callers', '', 1, 4, 1, 1],
          ['jitter', 'Timing scatter', '%', 0, 40, 1, 12],
        ],
      },
    ]),
  ),
}
const cricket = { seconds: 0.22, pitch: [4580, 4730, 4560], level: [-6, 0, -4], overtones: [0, -24] }
function sample(series, t) {
  const i = t * (series.length - 1),
    lo = Math.floor(i)
  return series[lo] + (series[lo + 1] - series[lo]) * (i - lo)
}
export function generate(p) {
  if (p.source === 'nature') return mix(p)
  const out = []
  for (let animal = 0; animal < p.count; animal++) {
    const rng = random(p.seed + Math.imul(7919, animal))
    const pitch = 2 ** (p.shift / 12) * (0.975 + 0.05 * rng())
    const x = p.count === 1 ? 0 : 30 * (animal / (p.count - 1) - 0.5)
    for (let start = 0.45 + animal * 0.42; start < DURATION - 0.15; ) {
      const c = p.source === 'cricket' ? cricket : calls[p.source][Math.floor(rng() * calls[p.source].length)]
      const length = c.seconds * (0.94 + 0.12 * rng())
      const hz = Math.round((pitch * c.pitch.reduce((a, b) => a + b, 0)) / c.pitch.length)
      const e = clip(start, Math.min(length, DURATION - start), 'Caller ' + (animal + 1), hz, x)
      const harmonics = c.overtones.map((x) => 10 ** (x / 20))
      const volume = (0.72 + 0.28 * rng()) * 10 ** ((c.loud || 0) / 20)
      let phase = rng() * TAU
      for (let i = 0; i < e.samples.length; i++) {
        const u = i / e.samples.length,
          t = i / RATE
        const f = pitch * sample(c.pitch, u)
        phase += (TAU * f) / RATE
        let tone = 0
        for (let j = 0; j < harmonics.length && (j + 1) * f < RATE * 0.48; j++)
          tone += harmonics[j] * Math.sin((j + 1) * phase)
        const gate = c === cricket ? Math.sin(Math.PI * u * 5) ** 4 : 1
        const grain = p.source === 'raven' ? 0.16 : 0.018
        e.samples[i] =
          volume *
          tone *
          gate *
          10 ** (sample(c.level, u) / 20) *
          (1 + grain * (2 * rng() - 1 + Math.sin(96 * t)))
      }
      fade(e.samples, 0.009)
      out.push(e)
      start += Math.max(length + 0.04, p.interval * (1 + ((2 * rng() - 1) * p.jitter) / 100))
    }
  }
  return out
}

export const presets = {
  'After the rain': ['nature', 'air', 1],
  'Coastal gull': ['gull', 'air', 55],
  'Cricket chorus': ['cricket', 'air', 45, { count: 3, interval: 0.6 }],
  'Raven echo': ['raven', 'air', 32, { echo: 54, slope: 18, second: 80, tilt: -8 }],
  'Whale at depth': ['whale', 'sea', 850, { depth: 600, interval: 3 }],
  'Toad duet': ['toad', 'air', 24, { count: 2 }],
}
