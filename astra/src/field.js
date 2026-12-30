import { cloud, scale, tau, cross, unit, add } from '../../atlas/field.js'
import { noiseField, clamp } from '../../atlas/paint.js'
import { paths, direction } from '../../atlas/paths.js'
import { variable, wind } from './activity.js'
import { color, physical } from './model.js'
import { continuum, extinction } from '../../atlas/spectral.js'

export function starField({ star, seed, q, spots, nm }, p) {
  const c = cloud(seed),
    noise = noiseField(seed)
  const active = star[0] === 'Red supergiant'
  const v = active ? variable(q) : { radius: 1, temp: 1, depth: 0, cooling: 1 }
  const extent = p.outer ? 3.25 : 1.35,
    R = v.radius / extent
  const temp = star[1] * v.temp
  const rgb = nm ? Array(3).fill(continuum(nm, temp)) : color(temp).map((x) => (x / 255) ** 2)
  const rough = q.rough / 100,
    phase = active ? q.day / 350 : 0
  const n = p.count
  for (let i = 0; i < n; i++) {
    const d = direction(i, n, c.rand),
      [x, y, z] = d
    const large = noise(x * 2.6, y * 2.6, z * 1.6 + phase)
    const f = star[2] > 10 ? 4 : 38
    const grain = noise(f * x, f * y, f * z + phase)
    const edge = 1 + rough * (0.14 * large + 0.04 * grain)
    const spot = clamp((noise(x * 7, y * 7, z * 7) + 0.18 * grain - 1 + spots * 0.86) * 6)
    const patch = clamp(0.65 + 1.65 * y - 0.72 * x + 0.34 * large + 0.17 * grain)
    const tint = rgb.map(
      (value, k) =>
        value * (1 - patch + patch * v.cooling * Math.exp(-v.depth * (nm ? extinction(nm) : 0.8 + 0.22 * k))),
    )
    const weight = (1 - 0.75 * spot) * Math.max(0.1, 1 + 0.6 * rough * large + 0.35 * grain) * v.temp ** 4
    c.put(
      scale(d, R * edge),
      (R * (1.8 + 0.95 * c.rand())) / Math.sqrt(n),
      (7 * R * R * weight) / n,
      tint,
      [-z, 0, x],
      c.rand() < 0.35 ? 1 : 2.6,
      1,
    )
  }
  const guides = []
  if (p.outer) {
    const turn = Math.min(2, wind(physical(star, 1, 0), q).turn * 0.9)
    const tilt = (q.tilt * Math.PI) / 180
    const pole = [Math.sin(tilt), Math.cos(tilt), 0]
    const jets = Array.from({ length: 7 }, () => c.ball())
    for (let i = 0; i < n / 2; i++) {
      const jet = i % 3 === 0
      const dir = jet ? unit(add(jets[i % 7], c.scatter(0.075 + 0.15 * rough))) : c.ball()
      const t = c.rand(),
        r = R * (1.06 + 1.53 * t)
      const curl = turn * t * t
      const x = dir[0] * Math.cos(curl) - dir[2] * Math.sin(curl)
      const d = [x, dir[1], dir[0] * Math.sin(curl) + dir[2] * Math.cos(curl)]
      const az = unit(cross(d, [0, 1, 0]))
      const axis = unit(add(d, az, turn * t))
      const amount = (0.33 + 0.08 * (q.loss + 18)) * (jet ? 1 + rough : 1) * (1 - 0.86 * t)
      c.put(scale(d, r), R * (0.016 + 0.05 * t), (R * R * amount * 3) / n, rgb, axis, 3.8)
      guides.push({ axis, normal: az, bow: 0.08 + 0.21 * turn })
    }
    // Short tangent patches along schematic tilted dipole loops.
    for (let i = 0; i < n / 4; i++) {
      const phi = (tau * (i % 12)) / 12
      const side = [pole[1] * Math.cos(phi), -pole[0] * Math.cos(phi), Math.sin(phi)]
      const reach = 1.28 + 0.9 * ((i % 5) / 4)
      const a = Math.acos(1 / Math.sqrt(reach)) * (2 * c.rand() - 1)
      const dir = add(scale(side, Math.cos(a)), pole, Math.sin(a))
      const tangent = add(scale(side, -Math.sin(a)), pole, Math.cos(a))
      const axis = unit(add(tangent, dir, -2 * Math.tan(a)))
      const strength = ((0.2 + 0.05 * (2 + q.field) + 0.004 * q.flare) * R * R) / n
      c.put(
        scale(dir, R * reach * Math.cos(a) ** 2),
        0.014 * R,
        strength,
        nm ? rgb : [0.24, 0.65, 1],
        axis,
        6,
      )
      guides.push({ axis, normal: dir, bow: -0.22 })
    }
  }
  const field = paths({ ...c.finish(), attachment: 'knots' }, p, (i, pos, sigma, axis, k) => {
    if (i >= n) return guides[i - n]
    return k ? { radial: [pos[0], 0, pos[2]] } : null
  })
  return {
    field,
    radius: R,
    entry: [star[0], 2 * extent * star[2] * 695700, 'km'],
    description: p.outer ? 'Photosphere, wind and dipole guides' : 'Photosphere only',
    split: n,
  }
}
