import { wrap } from './bezier.js'
import { encounter, initial, diskScale } from './encounter.js'
import { cloud, add, scale, tau, unit } from '../../atlas/field.js'
import { blend, noiseField } from '../../atlas/paint.js'
export const galaxies = [
  'spiral',
  'barred',
  'flocculent',
  'ringGalaxy',
  'lenticular',
  'elliptical',
  'irregular',
  'pair',
]
export const descriptions = {
  nucleus: [
    'Nucleus',
    'A compact concentration at the gravitational center. A bright nucleus alone cannot establish black hole activity.',
  ],
  bulge: ['Bulge', 'A centrally concentrated, thicker distribution of older stars.'],
  bar: ['Bar', 'A long stellar structure bridging the inner disk and the starts of the main arms.'],
  disk: ['Stellar disk', 'A warm, smooth disk. Surface density falls exponentially with radius.'],
  thick: ['Thick disk', 'A population with a larger vertical scale height and a shorter radial scale.'],
  halo: ['Stellar halo', 'Faint extended starlight around the galaxy. This view excludes dark matter.'],
  globular: [
    'Globular clusters',
    'Compact, sparse star clusters embedded in the stellar halo. Each point represents a population.',
  ],
  arms: [
    'Young stars',
    'Blue associations follow distorted spiral ridges, short segments or the rim of a ring.',
  ],
  gas: ['Diffuse gas', 'A broader filament network follows the same underlying spiral geometry.'],
  dust: [
    'Dust lanes',
    'Grains concentrated along the disk and the inner edges of arms absorb blue light most strongly. Isolate them to see column weight.',
  ],
  clouds: [
    'Molecular clouds',
    'Groups of compact condensations along the ridges mark potential star formation sites.',
  ],
  hii: ['H II regions', 'Pink knots mark ionized gas near associations of young stars.'],
  open: ['Open clusters', 'Young star clusters disperse around the sites of recent star formation.'],
  tails: [
    'Outer disk tracers',
    'Material that started in the outskirts. Compare the two disks before and after closest approach.',
  ],
}
const amber = [1, 0.68, 0.34],
  ivory = [1, 0.9, 0.73],
  blue = [0.28, 0.57, 1],
  red = [1, 0.075, 0.16]
export function galaxy(p, capture) {
  const { seed, id, count: N, spread: s } = p
  const { rand, normal, scatter, ball, put, finish } = cloud(seed)
  const noise = noiseField(seed + 47)
  const k = 2.7 * p.structure
  const pair = id === 'pair',
    ring = id === 'ringGalaxy',
    bar = id === 'barred',
    patchy = id === 'flocculent',
    ell = id === 'elliptical',
    ir = id === 'irregular'
  const disk = !ell && !ir,
    spiral = disk && id !== 'lenticular'
  const young = spiral || ir
  const arms = p.arms ?? (patchy ? 6 : 2),
    ratio = p.ratio ?? initial.ratio,
    detail = p.detail ?? 0.38
  const density = (8000 / N) ** 0.32
  const bulge = p.bulge ?? 1,
    formation = p.formation ?? 1,
    warp = p.warp ?? 0.35
  const phase = rand() * tau
  const offset = bar ? 0.34 : ring ? 0.59 : 0.092
  // A common ridge field ties the dust, gas and young populations together.
  function ridge(t, arm) {
    const r = ring ? 0.61 + 0.032 * Math.cos(t * tau * 3) : offset + (0.94 - offset) * t
    const theta = ring ? t * tau : phase + (tau * arm) / arms + k * Math.log(r / offset)
    const bump = noise(t * 6, arm * 1.881, 1.6)
    const spur = noise(t * 17, arm * 1.881, 4.5)
    const angle = theta + (bar ? Math.min(1, 5 * t) : 1) * ((patchy ? 0.46 : 0.16) * bump + 0.075 * spur)
    const rad = r + 0.018 * spur + 0.023 * bump
    return [rad * Math.cos(angle), 0, rad * Math.sin(angle)]
  }
  const knots = Array.from({ length: ir ? 13 : patchy ? 105 : 78 }, (_, i) => {
    const t = 0.04 + 0.87 * rand(),
      a = i % arms
    const pos = ir ? scatter(0.34) : ridge(t, a)
    const axis = ir ? ball() : add(ridge(t + 0.004, a), pos, -1)
    return { pos, axis, w: 0.006 + 0.028 * rand() ** 2, birth: rand() ** 3 }
  })
  const allocations = {
    nucleus: ir ? 0 : 1,
    bulge: ir ? 0 : ell ? 62 : 9,
    bar: bar ? 10 : 0,
    disk: disk ? 19 : 0,
    thick: disk ? 7 : 0,
    halo: ir ? 12 : 5,
    globular: 3,
    arms: young ? 19 : 0,
    gas: young ? 8 : 0,
    dust: young ? 14 : 0,
    clouds: young ? 6 : 0,
    hii: young ? 5 : 0,
    open: young ? 6 : 0,
    tails: pair ? 14 : 0,
  }
  const total = Object.values(allocations).reduce((a, b) => a + b)
  const populations = [],
    nativeShapes = new Float32Array(N * 5)
  let start = 0,
    quota = 0
  for (const [key, amount] of Object.entries(allocations)) {
    if (!amount) continue
    const { rand, normal, scatter, ball } = cloud(
      seed + Math.imul(Object.keys(descriptions).indexOf(key) + 1, 0x9e3779b9),
    )
    quota += amount
    const end = Math.round((N * quota) / total),
      count = end - start
    const [label, description] = descriptions[key]
    populations.push({ key, label, description, start, count })
    for (let i = 0; i < count; i++) {
      const secondary = pair && i % 2 === 1
      const R = pair ? diskScale(secondary ? ratio : 1) : 1
      const theta = rand() * tau,
        cs = Math.cos(theta),
        sn = Math.sin(theta)
      const fine = rand(),
        grain = 0.58 + 0.82 * rand(),
        g = normal()
      let pos,
        axis = [1, 0, 0],
        aspect = 1,
        w,
        rgb,
        weight
      if (key === 'nucleus') {
        pos = scatter(0.012)
        rgb = ivory
        w = 0.008
        weight = 0.013
      } else if (key === 'bulge' || key === 'halo') {
        const halo = key === 'halo'
        const a = halo ? 0.37 : ell ? 0.24 : 0.095
        const u = rand() / (1 + a * a) ** 1.5
        const r = a / Math.sqrt(u ** (-2 / 3) - 1)
        pos = scale(ball(), r)
        pos[1] *= halo ? 0.82 : ell ? 0.59 : 0.64
        pos[2] *= ell ? 0.79 : 1
        w = halo ? 0.058 + 0.046 * r : 0.008 + 0.079 * r
        weight = halo ? (ir ? 0.36 : 0.087) : (ell ? 0.88 : bar ? 0.08 : 0.14) * bulge
        rgb = blend(amber, ivory, 0.35 + 0.48 * rand())
      } else if (key === 'globular') {
        pos = scale(ball(), 0.2 + 0.78 * rand())
        w = 0.001 + 0.002 * rand() ** 4
        weight = 0.0028 * (0.3 + 3 * fine ** 5)
        rgb = blend(ivory, blue, rand() * 0.43)
      } else if (key === 'bar') {
        const t = rand() * 2 - 1
        axis = [Math.cos(phase), 0, Math.sin(phase)]
        pos = add(scatter(0.027), axis, t * 0.37)
        w = 0.017
        aspect = 2
        rgb = amber
        weight = 0.22 * (1.2 - 0.7 * Math.abs(t))
      } else if (key === 'disk' || key === 'thick') {
        const thick = key === 'thick'
        let r
        do {
          r = -(thick ? 0.16 : 0.213) * Math.log((1 - rand()) * (1 - rand()))
        } while (r > 1)
        pos = [r * cs, g * s * (thick ? 0.072 : 0.022), r * sn]
        axis = [-sn, 0, cs]
        const star = fine < 0.18
        w = star ? 0.0013 + 0.002 * rand() ** 2 : (thick ? 0.041 : 0.019) + 0.026 * r
        aspect = star ? 1 : 1.55
        rgb = thick ? amber : blend([1, 0.84, 0.57], [0.72, 0.8, 1], r)
        weight = (thick ? 0.143 : 0.69) * (star ? 0.04 + 0.18 * detail : 1) * (ring ? 0.56 : 1)
      } else if (key === 'tails') {
        const r = 0.66 + 0.34 * rand()
        pos = [r * cs, 0.024 * g * s, r * sn]
        axis = [-sn, 0, cs]
        w = 0.021
        aspect = 1.8
        weight = 0.15
        rgb = blend(ivory, blue, fine)
      } else if (key === 'clouds' || key === 'hii' || key === 'open' || ir) {
        const f = knots[Math.floor(rand() * knots.length)]
        const spread = key === 'open' ? 1.35 : key === 'hii' ? 0.42 : key === 'gas' ? 3 : 1
        pos = add(f.pos, scatter(f.w * spread * (ir ? 2.7 : 1)))
        axis = f.axis
        const pink = key === 'hii'
        w = pink ? 0.0035 + 0.4 * f.w : key === 'open' ? 0.0017 : 0.011 + 0.55 * f.w
        rgb = pink ? red : key === 'dust' ? [0.6, 1, 1.48] : key === 'open' ? ivory : blue
        weight =
          (pink ? 0.044 : key === 'open' ? 0.011 : key === 'dust' ? 0.31 : 0.063) *
          (0.4 + f.birth * 1.7) *
          (ir ? 1.65 : 1)
        if (key !== 'dust') weight *= formation
        aspect = key === 'open' || pink ? 1 : 2.2
      } else {
        const dust = key === 'dust',
          gas = key === 'gas'
        const a = Math.floor(rand() * arms),
          t = rand()
        const center = ridge(t, a)
        axis = add(ridge(t + 0.005, a), center, -1)
        const branch = rand() < 0.24
        const drift = (branch ? 0.09 * Math.sin(18 * t + phase) : 0) - (dust ? 0.031 : 0)
        const sd = (gas ? 0.067 : dust ? 0.011 : 0.024) + 0.019 * t
        pos = add(scale(center, 1 + drift), scatter(sd))
        pos[1] = s * g * (gas ? 0.024 : dust ? 0.011 : 0.014)
        if (dust && fine < 0.28) pos = [cs * t, g * s * 0.008, sn * t]
        const star = !dust && !gas && fine < 0.36
        w = star
          ? 0.00135 + rand() ** 4 * 0.002
          : gas
            ? 0.024
            : dust
              ? 0.007 + 0.009 * rand()
              : 0.008 + 0.009 * rand()
        aspect = star ? 1 : gas ? 2.6 : dust ? 5.5 : 3.6
        const flux = (0.55 + 0.45 * Math.cos(t * 3)) ** 0.55
        const knots = patchy ? 0.06 + Math.max(0, noise(14 * t, a * 2, 3) + 0.22) * 2 : 1
        weight =
          (gas ? 0.29 : dust ? 1.15 : star ? 0.04 + 0.22 * detail : 0.88) *
          flux *
          knots *
          (dust ? 1 : formation)
        rgb = dust ? [0.55, 1, 1.6] : gas ? [0.22, 0.29, 0.64] : blend(blue, [0.89, 0.96, 1], rand() ** 2)
      }
      if (!ell && !ir) pos[1] += warp * 0.15 * pos[0] * (pos[0] ** 2 + pos[2] ** 2)
      if (pair) {
        if (secondary) {
          // A distinct winding, arm phase and color for the companion.
          const phase = 0.82 * Math.log(0.08 + Math.hypot(pos[0], pos[2])) + 0.31
          const u = Math.cos(phase),
            v = Math.sin(phase)
          const turn = ([x, y, z]) => [x * u - z * v, y, x * v + z * u]
          pos = turn(pos)
          axis = turn(axis)
          if (key !== 'dust') rgb = blend(rgb, [0.59, 0.78, 1], 0.2)
          weight *= ratio ** 0.8
        }
        pos = scale(pos, R)
      }
      nativeShapes.set([Math.max(0.0006, w * R * grain), ...unit(axis), aspect], (start + i) * 5)
      const resolved = w > 0.004
      const spread = resolved ? density * (1.19 - 0.57 * detail) : 1
      put(
        pos,
        Math.max(0.0006, w * R * grain * spread),
        Math.max(1e-13, (weight * (pair ? 0.51 : 1)) / count),
        rgb,
        axis,
        aspect,
        key === 'dust' ? 3 : 1,
      )
    }
    start = end
  }
  const field = { ...finish(), populations, nativeShapes }
  if (!pair) return wrap(field, p)
  const snapshot = encounter(field, p)
  const sample = (epoch) => wrap(snapshot(epoch), p)
  capture?.(sample)
  return sample(p.epoch ?? initial.epoch)
}
