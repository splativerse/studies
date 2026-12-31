import { random } from '../../atlas/paint.js'
import { tau } from '../../atlas/field.js'

function stream(seed, salt) {
  const rand = random(Math.imul(seed ^ salt, 0x9e3779b1))
  for (let i = 0; i < 5; i++) rand()
  return rand
}
const hundredths = (x) => Math.round(100 * x) / 100

// Draw the total width separately from the number of rings. Leave enough
// radial room for closely spaced ringlets to show up at portrait scale.
export const configurations = [
  'Mixed',
  'Classic',
  'Broad disk',
  'Fine strands',
  'Outer hoop',
  'Dust torus',
  'Polar belts',
]
export function varyBands(seed, configuration = 'Mixed') {
  const roll = stream(seed, 0x81a5)
  const choice = roll()
  // Reserve roughly a third of mixed seeds for the original equatorial family.
  const family =
    configuration === 'Mixed'
      ? choice >= 0.66
        ? 'Classic'
        : configurations[2 + Math.floor((choice / 0.66) * (configurations.length - 2))]
      : configuration
  const rand = stream(seed, 0x8310)
  const bandCount = 1 + Math.floor(12 * rand() ** 1.35)
  const min = 0.14 + 0.045 * bandCount
  const layout = {
    bandCount,
    width: hundredths(min + (1.65 - min) * rand() ** 1.35),
    inner: hundredths(1.08 + 0.62 * rand() ** 2),
    gap: hundredths(0.16 + 0.42 * rand()),
    moonCount: Math.min(bandCount - 1, 1 + Math.floor(4 * rand())),
    inclination: 0,
    node: 0,
    thickness: 0.0002,
    depth: 1.3,
    contrast: 0.12,
  }
  if (family === 'Classic') return layout
  const range = (lo, hi) => hundredths(lo + (hi - lo) * roll())
  const count = (lo, hi) => lo + Math.floor(roll() * (hi - lo + 1))
  layout.node = (count(0, 359) + 75) % 360
  layout.inclination = count(1, 30)
  layout.contrast = range(0, 0.42)
  if (family === 'Broad disk') {
    layout.inner = range(1.07, 1.65)
    layout.width = range(2.8, 6)
    layout.bandCount = count(3, 12)
    layout.thickness = range(0.01, 0.08)
    layout.gap = range(0.08, 0.32)
    layout.depth = range(0.28, 1.14)
  } else if (family === 'Fine strands') {
    layout.bandCount = count(10, 20)
    layout.width = range(1.45, 4)
    layout.gap = range(0.5, 0.8)
    layout.thickness = 0.00005
    layout.depth = range(0.8, 2.25)
  } else if (family === 'Outer hoop') {
    layout.inner = range(2.4, 5)
    layout.width = range(0.04, 0.36)
    layout.bandCount = count(1, 3)
    layout.thickness = 0.0001
    layout.depth = range(0.8, 2.3)
  } else if (family === 'Dust torus') {
    layout.bandCount = count(1, 4)
    layout.width = range(0.35, 2.2)
    layout.thickness = range(0.11, 0.3)
    layout.depth = range(0.63, 1.45)
  } else if (family === 'Polar belts') {
    layout.inclination = count(60, 120)
    layout.width = range(0.5, 2.9)
    layout.thickness = range(0.01, 0.05)
    layout.depth = range(0.45, 1.35)
  }
  layout.moonCount = Math.min(layout.bandCount - 1, count(1, 4))
  return layout
}

// Partition integer radial samples. Reserve several bins per band and gap
// before dividing the remaining bins by independent, seeded weights.
function partition(count, total, min, rand) {
  const weights = Array.from({ length: count }, () => 0.1 + rand() ** 2)
  const extra = total - min * count
  const sum = weights.reduce((x, y) => x + y, 0)
  let used = 0,
    cumulative = 0
  return weights.map((w) => {
    cumulative += w
    const end = Math.round((cumulative * extra) / sum)
    const n = min + end - used
    used = end
    return n
  })
}

export function ringLayout(p, seed, bins) {
  const n = p.bandCount,
    rand = stream(seed, 0xdff1)
  if (!n) return null
  if (bins < 5 * n - 2) throw RangeError('Not enough radial samples for the requested bands')
  const vacant = n === 1 ? 0 : Math.min(bins - 3 * n, Math.max(2 * (n - 1), Math.round(p.gap * bins)))
  const widths = partition(n, bins - vacant, 3, rand)
  const spaces = partition(n - 1, vacant, 2, rand)
  const depths = new Float32Array(bins),
    gaps = []
  let start = 0
  for (let i = 0; i < n; i++) {
    const stop = start + widths[i]
    const density = 0.26 + 0.8 * rand()
    for (let j = start; j < stop; j++) {
      const edge = Math.min(j - start + 0.5, stop - j - 0.5)
      // Roll off thick belts along the radius as well as the normal.
      const taper = Math.min(widths[i] / 2, (p.thickness * bins) / p.width)
      const t = Math.min(1, edge / Math.max(0.5, taper))
      depths[j] = density * Math.min(1, 0.5 + edge / 3) * t * t * (3 - 2 * t)
    }
    if (i < n - 1) {
      const end = stop + spaces[i]
      gaps.push({
        index: i,
        start: stop,
        end,
        r: p.inner + ((stop + end) * 0.5 * p.width) / bins,
        width: (spaces[i] * p.width) / bins,
        phase: tau * rand() + 2 + i * Math.PI,
      })
      start = end
    }
  }
  const occupied = new Set([...gaps].sort((a, b) => b.width - a.width).slice(0, p.moonCount))
  const moons = gaps
    .filter((g) => occupied.has(g))
    .map((g) => ({ ...g, radius: Math.min(0.04, g.width * 0.13) }))
  return { depths, gaps, moons }
}

// Rotate the original XZ plane around its line of nodes in the host's
// equator. The three columns map local vectors into planet coordinates.
// A zero inclination preserves the original field for any node longitude.
export function ringFrame({ inclination = 0, node = 0 }) {
  const angle = (inclination * Math.PI) / 180,
    longitude = (node * Math.PI) / 180
  const c = Math.cos(angle),
    s = Math.sin(angle),
    u = Math.cos(longitude),
    v = Math.sin(longitude)
  const xz = u * v * (1 - c)
  return {
    x: [c + u * u * (1 - c), v * s, xz],
    normal: [-v * s, c, u * s],
    z: [xz, -u * s, c + v * v * (1 - c)],
  }
}
