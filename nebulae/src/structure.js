import { cloud, add, scale, unit, tau } from '../../atlas/field.js'
import { random } from '../../atlas/paint.js'

// The macrostructure uses an independent stream so changing the
// tessellation budget does not relocate the stars or the extinction field.
export function filaments(p) {
  const rng = random(Math.imul(p.seed ^ 0x733ee87, 0x9e3779b1))
  const { scatter, ball } = cloud(Math.floor(rng() * 4294967296))
  const family = Math.floor(5 * rng()),
    branches = 4 + Math.floor(rng() * 9)
  const extent = 0.5 + 0.6 * rng(),
    thickness = 0.056 + 0.09 * rng()
  const angle = tau * rng(),
    a = Math.cos(angle),
    b = Math.sin(angle),
    aspect = 0.43 + 0.55 * rng()
  const tilt = (rng() - 0.5) * 1.6
  const rotate = ([x, y, z]) => {
    const v = y * aspect * Math.cos(tilt) - z * Math.sin(tilt)
    return scale([a * x - b * v, b * x + a * v, y * aspect * Math.sin(tilt) + z * Math.cos(tilt)], extent)
  }
  const knots = []
  const hubs = [
    [-0.46, 0.15, -0.22],
    [0.41, -0.13, 0.2],
  ]
  for (let i = 0; i < branches; i++) {
    const phi = ((i + rng() * 0.8) * tau) / branches
    const out = [Math.cos(phi), Math.sin(phi), rng() - 0.5]
    const arm = ball()
    const s = i % 2 ? 1 : -1,
      join = rng() * 1.25 - 0.62
    const root = [join, 0.24 * Math.sin(join * 4), 0.14 * Math.cos(join * 3)]
    let from, to, bow
    switch (family) {
      case 0:
        from = scale(out, 0.59 + 0.46 * rng())
        to = scatter(0.105)
        bow = scale(arm, 0.27)
        break
      case 1:
        from = [-0.91, (rng() - 0.5) * 0.39, (rng() - 0.5) * 0.35]
        to = [0.93, (rng() - 0.5) * 0.3, (rng() - 0.5) * 0.26]
        bow = [0.06, 0.28 + 0.28 * rng(), s * 0.19]
        break
      case 2:
        from = scale(out, 0.8)
        to = [0.74 * Math.cos(phi + 1.6), 0.74 * Math.sin(phi + 1.6), rng() - 0.5]
        bow = scale(out, 0.31)
        break
      case 3:
        from = [join + 0.36 * arm[0], root[1] + s * (0.42 + 0.52 * rng()), arm[2] * 0.44]
        to = root
        bow = scale(arm, 0.24)
        break
      case 4:
        to = hubs[i % 2]
        from = add(to, out, 0.32 + 0.32 * rng())
        bow = scale(arm, 0.19)
        break
    }
    const phase = rng() * tau
    function center(t) {
      const u = 1 - t
      if (family === 3 && i === 0)
        return rotate([2 * t - 1, 0.24 * Math.sin((2 * t - 1) * 4), 0.14 * Math.cos((2 * t - 1) * 3)])
      if (family === 4 && i === 0) return rotate(add(scale(hubs[0], u), hubs[1], t))
      const pos = add(add(scale(from, u), to, t), bow, 4 * t * u)
      return rotate(add(pos, arm, 0.068 * Math.sin(phase + 8 * t) * p.structure))
    }
    const size = thickness * (0.48 + 0.86 * rng())
    const number = 6 + Math.floor(7 * rng())
    for (let j = 0; j < number; j++) {
      const t = (j + 0.45 * rng()) / number
      const width = size * (0.44 + 1.1 * rng()) * p.spread * extent
      const amount = (0.36 + 1.65 * rng() ** 3) * (0.7 + 0.68 * t)
      const pos = center(t)
      knots.push({ pos, width, amount, dir: unit(add(center(t + 0.001), pos, -1)) })
    }
  }
  const sorted = knots.slice().sort((a, b) => b.amount - a.amount)
  const sources = []
  for (const q of sorted) {
    if (sources.every((x) => Math.hypot(...add(x, q.pos, -1)) > 0.19 * extent)) sources.push(q.pos)
    if (sources.length === 4) break
  }
  while (sources.length < 4) sources.push(sorted[sources.length].pos)
  const morphology = {
    name: ['Converging filaments', 'Bent ridge', 'Broken shell', 'Branching spine', 'Twin complexes'][family],
    extent,
    branches,
    thickness,
  }
  return { knots, sources, morphology }
}
