import { crossSection } from './cut.js'
import { random, noiseField, clamp, blend, renderDisc } from '../../atlas/paint.js'
const bump = (x, w) => Math.exp(-(x * x) / (w * w))
export function draw(canvas, size, item, seed, angle = 0, cut = null) {
  renderDisc(canvas, size, worldSampler(item, seed, size, angle, cut))
}
export function worldSampler(
  { body: b, shell, p, inventory: q, taxonomy: type },
  seed,
  size = 0,
  angle = 0,
  cut = null,
) {
  const n = noiseField(seed),
    rng = random(seed)
  const face = cut && crossSection(cut, n, size)
  const gas = shell.kind === 'gas',
    ice = shell.kind === 'ice',
    loose = shell.kind === 'clump'
  // Estimate the requested area using equal-area samples on the sphere.
  // The same waterline is used in every view including the Gaussian field.
  let line = -Infinity
  if (q && type.wet) {
    if (q.coverage === 100) line = Infinity
    else {
      const levels = new Float32Array(2048)
      for (let i = 0; i < levels.length; i++) {
        const y = 1 - (2 * i + 1) / levels.length
        const r = Math.sqrt(1 - y * y),
          t = i * 2.39996323
        const x = r * Math.cos(t),
          z = r * Math.sin(t)
        levels[i] =
          n(3 * x, 3 * y, 3 * z) +
          0.48 * n(8 * x, 8 * y, 8 * z) +
          0.22 * n(24 * x, 24 * y, 24 * z) +
          0.1 * n(94 * x, 94 * y, 94 * z)
      }
      line = levels.sort()[Math.floor((q.coverage * levels.length) / 100)]
    }
  }
  const ca = Math.cos(angle),
    sa = Math.sin(angle)
  const sites = Array.from({ length: 32 }, () => {
    const a = rng() * 6.283,
      y = 2 * rng() - 1,
      r = Math.sqrt(1 - y * y)
    return [r * Math.cos(a), y, r * Math.sin(a), rng()]
  })
  const lg = Math.round(Math.log10(1 + b.mass) * 8) / 8
  const heat = clamp(Math.round((shell.heat || 0) / 50) / 13)
  const contrast = clamp(lg / 3)
  const rock = p.ice >= 1 && b.temp < 260 ? [141, 165, 177] : b.temp > 400 ? [158, 93, 57] : [156, 120, 92]
  const gasBase =
    b.temp > 450
      ? [181, 98, 75]
      : b.fraction < 0.7
        ? [69, 161, 182]
        : b.temp < 95
          ? [170, 152, 126]
          : [172, 100, 59]
  const spin = clamp(Math.log10(b.mass + 1) / 4)
  const prev = new Float32Array(size)
  let left = 0
  return (u, v, w, i) => {
    const x = u * ca + w * sa,
      y = v,
      z = w * ca - u * sa
    const a = n(3 * x, 3 * y, 3 * z)
    const c = n(8 * x, 8 * y, 8 * z)
    const f = n(24 * x, 24 * y, 24 * z)
    const grainy = n(94 * x, 94 * y, 94 * z)
    const broad = a + 0.48 * c + 0.22 * f + 0.1 * grainy
    const warp = x + 0.07 * c + 0.02 * f
    if (size && loose && Math.hypot(u, v * 1.12) > 0.83 + 0.15 * a + 0.039 * c + 0.008 * f) return null
    if (face) {
      const rgb = face(u, v)
      if (rgb) return rgb
    }
    let rgb,
      h = 0
    if (gas) {
      const eye = Math.hypot((x - 0.29) * 0.7, y - 0.32)
      const eddy = Math.sin(eye * 88 + 1.6 * a) * bump(eye, 0.16) * clamp(z * 3)
      const lat = y + 0.027 * broad + 0.025 * eddy + 0.016 * n(x * 6, y * 15, z * 6)
      const bands =
        n(warp * 1.8, lat * 22, z * 1.8) + 0.55 * n(x * 4, lat * 67, z * 4) + 0.14 * f + 0.09 * grainy
      const tint = clamp(0.5 + 0.36 * bands + 0.19 * Math.cos(lat * 33))
      rgb = blend(gasBase, [255, 239, 207], tint * (0.48 + spin * 0.6))
      rgb = blend(rgb, [199, 70, 30], bump(eye, 0.077) * clamp(z * 5) * contrast)
    } else {
      let first = -3,
        second = -3,
        idx = 0,
        idx2 = 0
      const count = shell.kind === 'soft' ? 28 : 14
      for (let k = 0; k < count; k++) {
        const q = sites[k],
          dot = q[0] * warp + q[1] * (y + 0.052 * f) + q[2] * (z + 0.07 * c)
        if (dot > first) {
          second = first
          idx2 = idx
          first = dot
          idx = k
        } else if (dot > second) {
          second = dot
          idx2 = k
        }
      }
      const edge = first - second
      const r = Math.sqrt(Math.max(0, 2 - 2 * (sites[idx][0] * x + sites[idx][1] * y + sites[idx][2] * z)))
      const hot = sites[idx][3]
      const plume = r / (0.06 + 0.16 * hot)
      const vent = bump(plume, 0.55),
        ring = bump(plume - 1, 0.14)
      const ridge = bump(edge, 0.026)
      h = broad * 0.24 + 0.025 * grainy
      rgb = rock
      if (shell.kind === 'plates' || shell.kind === 'soft') {
        const motion = Math.sin((idx + idx2) * 8.47)
        const width = shell.kind === 'plates' ? 0.035 : 0.085
        h += 0.55 * bump(edge, width) * motion * (0.8 + 0.6 * f) + 0.12 * hot
        rgb = blend([37, 70, 78], [204, 152, 90], clamp((h + 0.05) * 3))
        rgb = blend(rgb, [249, 225, 176], (h - 0.25) * 3.6)
        if (shell.kind === 'soft') h += 0.25 * ring + 0.2 * vent
      } else if (ice) {
        const split =
          ridge * (shell.ratio >= 1 ? 1 : 0.34) + 0.55 * bump(n(2 * x, 2 * y, 2 * z) + 0.05 * c, 0.038)
        h = 0.38 * h - 0.16 * split
        rgb = blend([200, 225, 226], [83, 46, 36], split)
      } else if (shell.kind === 'lava') {
        const lava = clamp((broad - 0.13) * 1.6 + 0.9 * ring + vent + 0.23 * ridge)
        rgb = blend([63, 52, 52], [248, 177, 65], 0.45 + f * 0.22 + broad * 0.3)
        rgb = blend(rgb, [255, 74, 12], lava)
        h += 0.13 * ring - 0.12 * vent
      } else {
        if (shell.kind === 'plume') {
          h += 0.48 * vent + 0.21 * ring - 0.34 * bump(plume, 0.13)
          rgb = blend(rock, [247, 185, 92], 0.7 * ring + vent + heat * 0.2)
        } else {
          h += 0.09 * ring - 0.17 * bump(plume, 0.84) + 0.02 * grainy
          rgb = blend(rock, [95, 91, 93], 0.4 - a * 0.5)
        }
      }
      if (q) {
        if (q.carbon > 25) rgb = blend(rgb, [54, 47, 64], 0.72 + 0.18 * c)
        if (q.metal > 50) rgb = blend(rgb, [156, 148, 143], 0.7 + 0.18 * a)
        // A thin, mobile frost fills low terrain. This is an illustrative
        // solid deposit in body coordinates, independent of the waterline.
        if (type.regime === 'Volatile ice') {
          const fill = clamp(0.48 - 3.4 * broad + 0.28 * y * y)
          const stain = clamp(0.44 + 0.45 * c - 0.32 * y + 0.12 * grainy)
          const upland = blend([201, 178, 153], [116, 61, 45], stain)
          const frost = type.ice === 'Nitrogen ice' ? [232, 227, 205] : [205, 216, 222]
          rgb = blend(upland, frost, fill)
          h *= 1 - 0.92 * fill
        }
        if (broad < line) {
          const shallow = clamp(1 - (line - broad) * 4)
          const sea =
            q.liquid === 'Hydrocarbons' ? [42, 33, 32] : q.liquid === 'Ammonia' ? [53, 93, 89] : [20, 72, 119]
          rgb = blend(sea, [74, 179, 174], 0.75 * shallow + 0.12 * (1 + c))
          h = 0.009 * f
        }
      }
      if (b.family === 'E') rgb = blend(rgb, [223, 195, 155], 0.31 + 0.21 * c)
    }
    // Field samples use the same geography without screen-space shading.
    if (!size)
      return {
        wet: !gas && broad < line,
        // Signed scalar used to taper local relief at this exact shoreline.
        shoreOffset: Number.isFinite(line) ? broad - line : line > 0 ? -1 : 1,
        rgb,
        relief: loose ? 0.83 + 0.15 * a + 0.039 * c + 0.008 * f : 1 + 0.025 * h,
        texture: broad,
      }
    const relief = gas ? 1 : Math.min(1.65, Math.max(0.43, 1 + (prev[i] - h + left - h) * size * 0.016))
    prev[i] = left = h
    const light = clamp(0.85 * w - 0.45 * u - 0.39 * v)
    const rim = loose ? 0 : Math.pow(1 - w, 3) * 0.25
    const brightness = (0.18 + 0.87 * light ** 0.64) * relief * (1 + 0.18 * broad + 0.09 * grainy)
    return rgb.map((val) => val * brightness + rim * val)
  }
}
