import { shape } from './paths.js'
import { filaments } from './structure.js'
import { bandwidth } from '../../atlas/bandwidth.js'
import { background } from './background.js'
import { cloud, add, scale, unit, cross, tau } from '../../atlas/field.js'
import { noiseField, blend } from '../../atlas/paint.js'
// Nominal diameter, unit, initial view elevation, component and interpretation.
export const catalog = {
  nursery: [
    'Stellar nursery',
    12,
    'pc',
    0.15,
    'Molecular gas, dust and young stars',
    'Dense condensations host young stars. Raise the stellar power, then vary obscuration to trace shadows in the dust.',
  ],
  ring: [
    'Planetary rings',
    280000,
    'km',
    0.42,
    'Orbiting ice and rock',
    'Narrow annuli and gaps sample a thin disk of orbiting debris. Drag toward edge-on to see its thickness.',
  ],
  belt: [
    'Debris belt',
    140,
    'AU',
    0.65,
    'Dust and planetesimals',
    'Collisions replenish small grains around a parent belt. The model adds a diffuse halo and a small orbital offset.',
  ],
  disk: [
    'Protoplanetary disk',
    300,
    'AU',
    0.62,
    'Gas and dust',
    'A flared disk has concentric gaps and a spiral perturbation. Gaps can have several causes.',
  ],
  oort: [
    'Oort cloud',
    180000,
    'AU',
    0.45,
    'Icy minor bodies',
    'This hypothetical reservoir surrounds its star in a thick shell with a flattened inner component. The particles stand for populations.',
  ],
  cirrus: [
    'Interstellar cirrus',
    45,
    'pc',
    0.4,
    'Diffuse dust and neutral gas',
    'Low-density turbulent sheets overlap in projection. Rotate the field to separate them.',
  ],
  dark: [
    'Dark nebula',
    6,
    'pc',
    0.1,
    'Cold absorbing dust',
    'Foreground dust absorbs light from a larger emitting cloud. Adjust the backlight or isolate the dust column.',
  ],
  molecular: [
    'Molecular complex',
    85,
    'pc',
    0.27,
    'Cold molecular gas',
    'A hierarchy of filaments and knots represents turbulent density structure before luminous stars emerge.',
  ],
  reflection: [
    'Reflection nebula',
    3,
    'pc',
    0.23,
    'Dust scattering starlight',
    'A nearby hot star lights the dust. The blue response illustrates stronger scattering at short wavelengths.',
  ],
  hii: [
    'H II region',
    22,
    'pc',
    0.45,
    'Photoionized hydrogen',
    'A hot central source illuminates the edge of a wind-cleared cavity. Warm tones suggest recombination emission.',
  ],
  planetary: [
    'Planetary nebula',
    1.2,
    'pc',
    0.25,
    'Ejected stellar envelope',
    'A compact hot remnant illuminates an expanding shell. A denser equator separates two polar lobes.',
  ],
  remnant: [
    'Supernova remnant',
    28,
    'pc',
    0.28,
    'Shocked gas and ejecta',
    'A corrugated expanding shell concentrates projected light near the rim. Fine arcs mark shocked material.',
  ],
}
export function generate(p) {
  const { id, seed, count: N, spread, structure } = p
  let morphology
  const cloudlet = cloud(seed)
  const { light, shadows, rand, normal, ball, put, scatter } = cloudlet
  const n = noiseField(seed + 921)
  const warm = [1, 0.55, 0.26],
    blue = [0.32, 0.62, 1],
    gold = [1, 0.81, 0.53],
    pink = [1, 0.18, 0.14]
  const s = spread,
    k = structure
  if (['ring', 'belt', 'disk', 'oort'].includes(id)) {
    const ring = id === 'ring',
      disk = id === 'disk',
      oort = id === 'oort'
    if (!ring) light([0, 0, 0], [1, 0.91, 0.79], 1.4, 0.055)
    for (let i = 0; i < N; i++) {
      const a = tau * rand(),
        cs = Math.cos(a),
        sn = Math.sin(a)
      const r = oort
        ? 0.025 + 0.92 * rand() ** 1.45
        : ring
          ? 0.29 + 0.65 * rand()
          : disk
            ? 0.07 + 0.85 * rand()
            : 0.61 + 0.078 * s * normal()
      const halo = !ring && !disk && !oort && rand() < 0.2
      const rr = halo ? r + 0.19 * rand() : r
      const thick = ring ? 0.006 : disk ? 0.085 * rr : halo ? 0.13 : 0.046
      let pos = [cs * rr - (id === 'belt' ? 0.09 : 0), thick * s * normal(), sn * rr]
      if (oort && rand() < 0.84) pos = scale(ball(), r)
      const gaps = ring || disk ? (0.55 + 0.45 * Math.cos(55 * r + k * Math.sin(9 * r))) ** 1.2 : 1
      const division = ring && ((r > 0.65 && r < 0.69) || (r > 0.86 && r < 0.87)) ? 0.02 : 1
      const wave = disk ? 1 + 0.7 * Math.sin(a * 2 - 13 * Math.log(r)) : 1
      const w = oort ? 0.002 + rand() ** 4 * 0.006 : ring ? 0.0028 : disk ? 0.007 + 0.016 * rand() : 0.004
      const density = ((oort ? 0.82 : ring ? 1.25 : 2.3) * (0.09 + gaps) * division * wave * r * r) / N
      put(
        pos,
        w,
        density,
        blend([0.34, 0.53, 0.82], gold, 0.5 + 0.45 * Math.sin(36 * r)),
        [-sn, 0, cs],
        oort ? 1 : 2 + 3 * (id === 'belt' ? 1 : k),
      )
    }
  } else if (['planetary', 'remnant', 'hii'].includes(id)) {
    const bipolar = id === 'planetary',
      shock = id === 'remnant'
    if (!shock) light([0, 0, 0], [0.87, 0.91, 1], bipolar ? 2.7 : 4)
    for (let i = 0; i < N; i++) {
      const d = ball(),
        [x, y, z] = d
      const distortion = n(x * 4, y * 4, z * 4) + 0.36 * n(x * 15, y * 15, z * 15)
      const inner = rand() < 0.26
      const r =
        (inner ? 0.52 : 0.79) * (1 + k * (shock ? 0.15 : 0.085) * distortion) +
        s * (shock ? 0.019 : 0.044) * normal()
      let pos = scale(d, r)
      if (bipolar) pos = [x * r * (0.41 + 0.34 * y * y), y * r * 1.18, z * r * (0.41 + 0.34 * y * y)]
      const color = blend(
        inner ? blue : shock ? warm : pink,
        inner ? [0.24, 1, 0.72] : gold,
        0.44 + 0.56 * distortion,
      )
      const w = 0.006 + rand() ** 2 * 0.025
      put(
        pos,
        w,
        ((shock ? 0.9 : 1.35) * Math.exp(0.74 * distortion)) / N,
        color,
        cross(d, [0.35 * distortion + 0.35, 0.5 + 0.4 * n(6 * x, 5 * y, 7 * z), n(3 * x, 4 * y, 5 * z)]),
        1.6 + 2 * k,
      )
    }
  } else {
    // Continuous curves carry correlated, multiscale gas and extinction lobes.
    const nursery = id === 'nursery',
      reflect = id === 'reflection',
      cirrus = id === 'cirrus'
    const complex = nursery || id === 'dark' || id === 'molecular' ? filaments(p) : null
    const knots = complex?.knots ?? []
    morphology = complex?.morphology
    const arms = complex ? 0 : cirrus ? 12 : 7
    for (let j = 0; j < arms; j++) {
      const a = (j / arms) * tau
      const x = cirrus ? -1 : Math.cos(a) * 0.84,
        y = cirrus ? j / arms - 0.5 : Math.sin(a) * 0.68
      const z = 0.25 * normal(),
        phase = rand() * tau
      const curve = (t) => [
        x * (1 - t) + (cirrus ? t : 0) + 0.135 * Math.sin(7 * t + phase),
        y * (cirrus ? 1 : 1 - t) + 0.16 * Math.cos(5 * t + phase),
        z * (1 - t) + 0.2 * Math.sin(4 * t + phase),
      ]
      for (let l = 0; l < 8; l++) {
        const t = (l + 0.25 * rand()) / 8
        const pos = curve(t)
        const width = (0.045 + rand() * 0.085) * s
        const amount = (0.3 + rand() ** 2) * (0.7 + 0.6 * t)
        knots.push({ pos, width, amount, dir: unit(add(curve(t + 0.01), pos, -1)) })
      }
    }
    for (const { pos, width, amount } of knots)
      shadows.push({ pos, sigma: width * 1.15, weight: amount * width * width * 2.8 })
    if (nursery) {
      light(complex.sources[0], [1, 0.62, 0.28], 0.44)
      light(complex.sources[1], [0.25, 0.55, 1], 0.85)
      light(complex.sources[2], [0.55, 0.82, 1], 0.72)
      light(complex.sources[3], [1, 0.28, 0.13], 0.58)
    }
    if (reflect) light([0.34, 0.14, 0.1], [0.36, 0.63, 1], 1.7)
    const clusters = knots.map((q) => Array.from({ length: 9 }, () => add(q.pos, scatter(q.width * 0.67))))
    for (let i = 0; i < N; i++) {
      const j = Math.floor(rand() * knots.length)
      const { pos, width, amount, dir } = knots[j]
      const scaleLevel = rand()
      const center = scaleLevel < 0.4 ? pos : clusters[j][Math.floor(rand() * 9)]
      let pt = add(center, scatter(width * (0.16 + 0.78 * (1 - scaleLevel)) * s))
      pt = add(pt, dir, width * normal())
      const [x, y, z] = pt
      const f = n(x * 6, y * 6, z * 6) + 0.47 * n(x * 17, y * 17, z * 17) + 0.19 * n(x * 48, y * 48, z * 48)
      pt[1] += 0.047 * k * f
      const tint = reflect
        ? blue
        : id === 'dark'
          ? [0.65, 1, 1.35]
          : blend([0.24, 0.44, 0.75], [1, 0.39, 0.17], 0.5 + f * 0.73)
      const w = (0.0045 + 0.038 * (1 - scaleLevel) ** 2) * s
      put(
        pt,
        w,
        (amount * (0.13 + 1.8 * (1 - scaleLevel)) * Math.exp(Math.min(2, k * f)) * (nursery ? 1.3 : 1.1)) / N,
        tint,
        add(dir, [n(x * 10, y * 10, z * 10), n(x * 12, y * 12, z * 12), n(x * 9, y * 9, z * 9)], 0.35 * k),
        1.3 + k * 1.4,
      )
    }
  }
  const field = cloudlet.finish()
  if (morphology) field.morphology = morphology
  if (id === 'dark') field.background = background(seed)
  const profile = {
    ring: [0.0038, 6, 0.22],
    belt: [0.011, 4, 0.26],
    disk: [0.014, 3, 0.26],
    oort: [0.009, 1, 0.38],
    remnant: [0.023, 2.6, 0.38],
    planetary: [0.018, 2.2, 0.36],
    hii: [0.024, 2.4, 0.38],
  }[id] ?? [0.019 * s * (morphology?.extent ?? 1), 1.8 + k * 1.15, 0.28]
  return shape(bandwidth(field, p, profile), p)
}
