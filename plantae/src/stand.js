import { specialForms } from './forms.js'
import { grow, randomStream } from './grow.js'
import { clamp, express } from './model.js'

// Draw the same four variates for every lineage. Vary within structural
// limits so a leafless or unbranched plant keeps that growth strategy.
function neighbor(p, rng, foliage) {
  const h = rng(),
    b = rng(),
    w = rng(),
    size = rng()
  const vary = (v, x, range) => Math.round(100 * clamp((v + range * (2 * x - 1)) / 100))
  const stature = (ratio) => Math.max(0.025, Math.min(100, p.stature * ratio))
  if (foliage === 'Fan palm' || foliage === 'Coconut palm')
    return {
      ...p,
      foliage: 'Broadleaf',
      habit: 30 + Math.round(h * 30),
      forks: 40 + Math.round(35 * b),
      blade: 40 + Math.round(40 * w),
      stature: stature(0.08 + 0.23 * size),
    }
  const tree = p.extension === 'Upright' && ((p.support >= 55 && p.stature >= 1) || p.storage >= 55)
  const narrow = p.blade <= 30
  const habit = vary(p.habit, h, tree ? 6 : 12)
  return {
    ...p,
    foliage: foliage ?? p.foliage,
    habit: tree && p.habit >= 80 ? Math.max(80, habit) : habit,
    forks: p.forks === 0 ? 0 : Math.max(1, vary(p.forks, b, Math.min(18, p.forks * 0.4))),
    blade:
      p.blade === 0
        ? 0
        : narrow
          ? Math.min(30, Math.max(1, vary(p.blade, w, 6)))
          : Math.max(31, vary(p.blade, w, 12)),
    stature: stature(0.64 + 0.58 * size),
  }
}

// Single synchronous interaction step. Estimate potential crowns, rasterize
// their footprints, then regrow every individual with its local resources.
export function stand(seed, p, mode = 'Stand', shelter = true) {
  const rng = randomStream(seed)
  const env = express(p)
  const focal = grow(seed, p)
  // The spread of basal leaves and arching fronds is independent of
  // the height of their supporting axis. Use their actual mature reach.
  const special = specialForms.includes(p.extension)
  const adult = special && p.age !== 50 ? grow(seed, { ...p, age: 50 }) : focal
  const spacing = special
    ? 1.48 * adult.crown.radius
    : env.reach * (0.35 + 1.24 * (1 - env.habit) + 0.21 * env.spread)
  const members = []
  for (let i = 0; i < 9; i++) {
    const other = i > 0 && mode === 'Mixed' && i % 2 === 1
    const params = other ? neighbor(p, rng, focal.foliage?.name) : { ...p }
    const theta = ((i - 1) * Math.PI) / 4
    const dist = i ? spacing * (0.89 + 0.32 * rng()) : 0
    const x = Math.cos(theta) * dist,
      z = Math.sin(theta) * dist
    const s = i ? Math.floor(rng() * 2 ** 32) : seed
    const plant = i ? grow(s, params) : focal
    const { radius, height, fullCount } = plant.crown
    const fullOpacity = 0.16 + 0.6 * clamp(Math.log10(fullCount + 1) / 3) * (0.5 + plant.env.blade * 0.5)
    const skeleton =
      (0.16 * (1 - plant.life.topple) * plant.axes.length) /
      Math.max(1, plant.axes.length + plant.shed.axes.length)
    const opacity = plant.mat
      ? 0.4 * plant.mat.radius
      : skeleton + ((fullOpacity - 0.16) * plant.condition.leafArea) / Math.max(1, fullCount)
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
      ageFactor: plant.life.ageFactor,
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
    a.env.energy *= a.ageFactor
  }
  return {
    members,
    side: spacing * 2.6,
    cover: cover / size ** 2,
    delta: members[0].env.energy - env.energy * members[0].ageFactor,
  }
}
