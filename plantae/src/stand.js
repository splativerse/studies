import { grow, randomStream } from './grow.js'
import { clamp, express } from './model.js'

// Single synchronous interaction step. Estimate potential crowns, rasterize
// their footprints, then regrow every individual with its local resources.
export function stand(seed, p, mode = 'Stand', shelter = true) {
  const rng = randomStream(seed)
  const env = express(p)
  const spacing = env.reach * (0.35 + 1.24 * (1 - env.habit) + 0.21 * env.spread)
  const members = []
  for (let i = 0; i < 9; i++) {
    const other = i > 0 && mode === 'Mixed' && i % 2 === 1
    const params = other
      ? {
          ...p,
          habit: Math.round(rng() * 100),
          forks: Math.round(rng() * 100),
          blade: Math.round(10 + 90 * rng()),
          stature: Math.max(0.025, Math.min(100, p.stature * (0.35 + 1.15 * rng()))),
        }
      : { ...p }
    const theta = ((i - 1) * Math.PI) / 4
    const dist = i ? spacing * (0.89 + 0.32 * rng()) : 0
    const x = Math.cos(theta) * dist,
      z = Math.sin(theta) * dist
    const s = i ? Math.floor(rng() * 2 ** 32) : seed
    const plant = grow(s, params)
    let radius = 0,
      height = 0
    for (const a of [...plant.axes, ...plant.shed.axes])
      for (const v of a.pts) {
        radius = Math.max(radius, Math.hypot(v.x, v.z))
        height = Math.max(height, v.y)
      }
    for (const l of [...plant.leaves, ...plant.shed.leaves]) {
      radius = Math.max(radius, Math.hypot(l.origin.x + l.dir.x * l.len, l.origin.z + l.dir.z * l.len))
      height = Math.max(height, l.origin.y + l.len * (l.dir.y - l.bend))
    }
    radius = Math.max(0.05 * plant.env.reach, radius * 0.76)
    const fullCount = plant.leaves.length + plant.shed.leaves.length
    const fullOpacity = 0.16 + 0.6 * clamp(Math.log10(fullCount + 1) / 3) * (0.5 + plant.env.blade * 0.5)
    const skeleton = (0.16 * plant.axes.length) / (plant.axes.length + plant.shed.axes.length)
    const opacity = skeleton + ((fullOpacity - 0.16) * plant.leaves.length) / Math.max(1, fullCount)
    const active = plant.env.season.activity
    members.push({
      seed: s,
      params,
      x,
      z,
      height,
      radius,
      opacity,
      fullOpacity,
      active,
      hits: 0,
      shade: 0,
      cover: 0,
      fullShade: 0,
      fullCover: 0,
    })
  }
  const size = 48
  let cover = 0
  for (let i = 0; i < size; i++)
    for (let j = 0; j < size; j++) {
      const x = 3 * spacing * ((i + 0.5) / size - 0.5),
        z = 3 * spacing * ((j + 0.5) / size - 0.5)
      const stack = members.filter((a) => Math.hypot(x - a.x, z - a.z) < a.radius)
      stack.sort((a, b) => b.height - a.height)
      let transmission = 1,
        fullTransmission = 1
      for (const a of stack) {
        a.hits++
        a.shade += 1 - transmission
        transmission *= 1 - a.opacity
        a.fullShade += 1 - fullTransmission
        fullTransmission *= 1 - a.fullOpacity
      }
      for (const a of stack) {
        a.cover += 1 - transmission / (1 - a.opacity)
        a.fullCover += 1 - fullTransmission / (1 - a.fullOpacity)
      }
      cover += 1 - transmission
    }
  for (const a of members) {
    // Historical competition shaped the skeleton. Current foliage affects
    // today's resources without retroactively changing mature branch lengths.
    function resources(full) {
      const hits = Math.max(1, a.hits)
      const overlap = (full ? a.fullCover : a.cover) / hits
      const transmission = 1 - (full ? a.fullShade : a.shade) / hits
      const moisture = express(a.params).water
      const saving = shelter ? 0.51 * overlap * (1 - moisture) * clamp(p.wetness / 10) : 0
      const draw = members.reduce(
        (sum, b) =>
          a === b
            ? sum
            : sum +
              (full ? 1 : b.active) * Math.max(0, 1 - Math.hypot(a.x - b.x, a.z - b.z) / (spacing * 1.65)),
        0,
      )
      return { transmission, waterDelta: saving - 0.086 * draw * moisture }
    }
    a.site = { ...resources(false), history: resources(true) }
    a.env = express(a.params, a.site)
  }
  return { members, cover: cover / size ** 2, delta: members[0].env.energy - env.energy }
}
