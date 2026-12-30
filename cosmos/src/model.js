import { galaxy, galaxies } from './galaxy.js'
import { bandwidth } from '../../atlas/bandwidth.js'
import { cloud, add, scale, unit, cross, dot, norm, tau } from '../../atlas/field.js'
import { blend } from '../../atlas/paint.js'
export const catalog = {
  spiral: [
    'Spiral galaxy',
    32,
    'kpc',
    1.04,
    'Thin disk, bulge and spiral arms',
    'Hot tracers outline logarithmic arms. A warmer, smoother population fills the older disk. Rotate toward edge-on to see the central bulge.',
  ],
  barred: [
    'Barred spiral',
    44,
    'kpc',
    1.24,
    'Stellar bar and spiral arms',
    'A central bar joins two curved arms. Increase winding to tighten the pattern.',
  ],
  flocculent: [
    'Flocculent spiral',
    24,
    'kpc',
    1.1,
    'Broken arms and star-forming complexes',
    'Short segments trace patches of active star formation. Change arm count and compare with a continuous spiral.',
  ],
  ringGalaxy: [
    'Ring galaxy',
    48,
    'kpc',
    0.86,
    'Stellar disk with a bright annulus',
    'A ring of young stars and gas illustrates a propagating disturbance in a disk. This example does not integrate a collision.',
  ],
  elliptical: [
    'Elliptical galaxy',
    23,
    'kpc',
    0.55,
    'Pressure-supported stellar population',
    'A smooth triaxial profile is centrally concentrated. The apparent axis ratio depends on orientation.',
  ],
  lenticular: [
    'Lenticular galaxy',
    35,
    'kpc',
    0.33,
    'Bulge and smooth stellar disk',
    'A disk and bulge remain visible without a prominent spiral pattern.',
  ],
  irregular: [
    'Irregular galaxy',
    5,
    'kpc',
    0.4,
    'Scattered star-forming regions',
    'Young knots occupy displaced clumps. There is no imposed central symmetry.',
  ],
  pair: [
    'Interacting pair',
    100,
    'kpc',
    0.94,
    'Two disks and tidal streams',
    'Follow an unequal pair through a close passage. Gravity pulls outer stars into tails and bridges. Isolate the outer disk tracers and compare the same time with mutual gravity off.',
  ],
  open: [
    'Open star cluster',
    8,
    'pc',
    0.27,
    'Loose association of stars',
    'Individual lights collect in a few loosely grouped knots within a diffuse halo.',
  ],
  globular: [
    'Globular cluster',
    65,
    'pc',
    0.5,
    'Dense bound stellar system',
    'A spherical population follows a truncated Plummer profile. The inner population covers a very small fraction of the volume.',
  ],
  group: [
    'Galaxy group',
    2,
    'Mpc',
    0.46,
    'Small association of galaxies',
    'A few large members share a halo with smaller satellite systems.',
  ],
  cluster: [
    'Galaxy cluster',
    4,
    'Mpc',
    0.4,
    'Member galaxies and hot gas',
    'Light concentrates around a central galaxy, with an extended intracluster medium and smaller infalling groups.',
  ],
  supercluster: [
    'Supercluster',
    110,
    'Mpc',
    0.45,
    'Connected knots and bridges',
    'Several concentrations of galaxies lie along curved filaments. The entire complex need not be gravitationally bound.',
  ],
  web: [
    'Cosmic web',
    320,
    'Mpc',
    0.1,
    'Void interiors, walls, filaments and nodes',
    'A three-dimensional Voronoi construction concentrates matter between expanding voids. It is an illustration of topology. The bubbles have no physical membranes.',
  ],
  walls: [
    'Void walls',
    320,
    'Mpc',
    0.1,
    'Sheets at the edges of voids',
    'The same void seeds as Cosmic web generate the walls. Inspect a thin slice to see the cellular cross-section.',
  ],
}
const gold = [1, 0.67, 0.34],
  blue = [0.28, 0.58, 1],
  white = [0.88, 0.92, 1]
function web(c, p) {
  const { rand, scatter, put } = c
  const sites = Array.from({ length: Math.round(12 + 24 * p.structure) }, () => [
    rand() * 2 - 1,
    rand() * 2 - 1,
    rand() * 2 - 1,
  ])
  const N = p.count
  // Project to the bisector of the nearest two seeds, then to the
  // intersection with one or two more bisectors. Reject hidden faces.
  for (let i = 0; i < N; ) {
    let x = [rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1]
    let a,
      b,
      d0 = Infinity,
      d1 = Infinity
    for (const q of sites) {
      const d = (x[0] - q[0]) ** 2 + (x[1] - q[1]) ** 2 + (x[2] - q[2]) ** 2
      if (d < d0) {
        b = a
        d1 = d0
        a = q
        d0 = d
      } else if (d < d1) {
        b = q
        d1 = d
      }
    }
    const r = rand()
    const order = p.id === 'walls' ? 1 : r < 0.06 ? 0 : r < 0.36 ? 1 : r < 0.85 ? 2 : 3
    const basis = [],
      used = [a]
    let valid = true
    for (let j = 0; j < order; j++) {
      let dist = Infinity,
        dir
      for (const q of j ? sites : [b]) {
        if (used.includes(q)) continue
        const ba = add(q, a, -1)
        let delta = add(q, x, -1),
          ax = add(a, x, -1)
        const residual = dot(delta, delta) - dot(ax, ax)
        if (residual < -1e-6) {
          valid = false
          break
        }
        let g = ba
        for (const e of basis) g = add(g, e, -dot(g, e))
        const len = norm(g)
        if (len < 1e-7) continue
        const t = residual / (2 * len)
        if (t < dist) {
          dist = t
          dir = unit(g)
          b = q
        }
      }
      if (!valid || !dir || dist > 0.6) {
        valid = false
        break
      }
      used.push(b)
      basis.push(dir)
      x = add(x, dir, dist)
    }
    if (!valid || x.some((v) => Math.abs(v) > 1)) continue
    if (order > 1) {
      const d = (q) => (x[0] - q[0]) ** 2 + (x[1] - q[1]) ** 2 + (x[2] - q[2]) ** 2
      const boundary = d(a) - 1e-6
      if (sites.some((q) => d(q) < boundary)) continue
    }
    const dir = order === 2 ? cross(...basis) : order === 1 ? cross(basis[0], c.ball()) : [1, 0, 0]
    const w = (0.0025 + rand() ** 3 * 0.011) * p.spread
    const tint = [blue, [0.26, 0.41, 0.78], [0.3, 0.72, 1], [1, 0.57, 0.19]][order]
    put(
      add(x, scatter(0.012 * p.spread)),
      w,
      [0.05, 0.44, 0.84, 1.8][order] / N,
      tint,
      dir,
      order === 2 ? 3.8 : order === 1 ? 2 : 1,
      1,
    )
    i++
  }
}
export function generate(p) {
  if (galaxies.includes(p.id)) return galaxy(p)
  const c = cloud(p.seed),
    { rand, normal, scatter, put, ball } = c
  const { id, spread: s, structure: k, count: N } = p
  if (id === 'web' || id === 'walls') {
    web(c, p)
    return bandwidth(c.finish(), p, [0.02 * s, 3, 0.45])
  }
  const clumps = Array.from(
    { length: id === 'cluster' ? Math.round(350 * k) : id === 'group' ? 18 : 9 },
    () => ({ center: scatter(0.34), axis: ball(), w: 0.005 + 0.025 * rand() }),
  )
  for (let i = 0; i < N; i++) {
    const hot = rand(),
      grain = rand(),
      w = 0.0016 + grain ** 4 * 0.012
    const q = clumps[Math.floor(rand() * clumps.length)]
    if (id === 'cluster' || id === 'group') {
      if (rand() < (id === 'cluster' ? 0.27 : 0.12)) {
        put(scatter(0.34 * s), 0.035, 0.41 / N, [0.2, 0.31, 0.75])
        continue
      }
      const large = rand() < 0.16
      put(
        add(large ? [0, 0, 0] : q.center, scatter((large ? 0.048 : q.w) * s)),
        w,
        0.82 / N,
        blend(blue, gold, hot),
        q.axis,
        1 + rand() * 2,
        1,
      )
    } else if (id === 'supercluster') {
      const j = Math.floor(rand() * 8),
        a = clumps[j].center,
        b = clumps[j + 1].center
      const t = rand(),
        delta = add(b, a, -1)
      const pos = add(a, delta, t)
      pos[1] += 0.11 * Math.sin(t * Math.PI)
      put(
        add(pos, scatter(s * (0.018 + 0.023 * rand()))),
        w,
        (0.44 + Math.abs(t - 0.5)) / N,
        blend(blue, gold, Math.abs(t - 0.5) ** 4 * 17),
        delta,
        2.1,
        1,
      )
    } else if (id === 'open') {
      const diffuse = rand() < 0.4
      const pos = diffuse ? scatter(0.35) : add(q.center, scatter(0.086 * s))
      put(
        pos,
        0.0013 + grain ** 9 * 0.0038,
        (0.1 * (0.2 + hot ** 5 * 4)) / N,
        blend(blue, gold, rand()),
        q.axis,
        1,
        1,
      )
    } else if (id === 'globular') {
      const a = 0.14 * s
      const u = rand() / (1 + a * a) ** 1.5
      const pos = scale(ball(), a / Math.sqrt(u ** (-2 / 3) - 1))
      put(
        pos,
        0.0012 + grain ** 6 * 0.003,
        (0.09 + hot ** 6 * 2) / N,
        blend(gold, white, rand()),
        [1, 0, 0],
        1,
        1,
      )
    }
  }
  const field = c.finish()
  return id === 'open' || id === 'globular'
    ? field
    : bandwidth(field, p, [id === 'cluster' ? 0.008 : 0.012, 2.7, 0.25])
}
