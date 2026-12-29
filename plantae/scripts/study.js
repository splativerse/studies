import { defaults, studies, valueAt } from '../src/model.js'
import { grow, bladePoint } from '../src/grow.js'
import { layout } from '../src/array.js'
import { stand } from '../src/stand.js'

// Use geometric descriptors, deliberately excluding color and absolute scale.
function descriptor(plant) {
  let height = 0,
    radius = 0,
    area = 0
  function measure(v) {
    height = Math.max(height, v.y)
    radius = Math.max(radius, Math.hypot(v.x, v.z))
  }
  for (const a of plant.axes) a.pts.forEach(measure)
  for (const l of plant.leaves) {
    measure(bladePoint(l, 1, 0, plant.env.submerged))
    area += l.len * l.half * 1.35
  }
  return [
    Math.log2(height / (2 * radius)),
    Math.log2(plant.axes.length),
    Math.log2(1 + area / (Math.PI * radius * radius)),
  ]
}
const seed = 1729,
  base = defaults
console.log('Seed', seed, '· full 4³ grid · occupied bins (aspect, shoot count, blade area ratio)')
const axes = studies['Growth forms'][1]
const { cells } = layout({ seed, base, axes, n: 4 })
for (const fixed of [null, ...axes]) {
  const bins = new Set()
  for (const cell of cells) {
    const p = { ...cell.params }
    if (fixed) p[fixed] = base[fixed]
    const values = descriptor(grow(seed, p))
    bins.add(values.map((x) => Math.floor(x)).join(','))
  }
  console.log(fixed ? 'Fix ' + fixed : 'All vary', bins.size)
}
console.log('Equal effort · 64 specimens per sweep · bins at seeds 1729, 7, 199')
for (const sweep of [
  axes,
  ...axes.map((k) => axes.filter((a) => a !== k)),
  ['spread', 'blade', 'support'],
  ['wetness', 'temp', 'light'],
]) {
  const n = sweep.length === 2 ? 8 : 4
  const scores = [1729, 7, 199].map((s) => {
    const bins = new Set()
    for (let i = 0; i < 64; i++) {
      const p = { ...base }
      sweep.forEach((k, j) => (p[k] = valueAt(k, (Math.floor(i / n ** j) % n) / (n - 1))))
      bins.add(
        descriptor(grow(s, p))
          .map((x) => Math.floor(x))
          .join(','),
      )
    }
    return bins.size
  })
  console.log(sweep.join(' + '), scores.join(' / '))
}
console.log('Focal growth score · solo / stand without shelter / stand / mixed')
for (const [name, [overrides]] of Object.entries(studies)) {
  const p = { ...base, ...overrides }
  const scores = [
    grow(seed, p).env.energy,
    ...[
      ['Stand', false],
      ['Stand', true],
      ['Mixed', true],
    ].map(([mode, shelter]) => stand(seed, p, mode, shelter).members[0].env.energy),
  ]
  console.log(name, scores.map((x) => Math.round(x * 100)).join(' / '))
}
