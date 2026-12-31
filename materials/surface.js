import { plateField } from './plates.js'
// All distances are fractions of a tile. Wrap lattice indices, including
// the sites just outside the tile used by the cellular distance field.
export const clamp = (x) => Math.max(0, Math.min(1, x))
export function random(seed) {
  return () => {
    let n = (seed = (seed + 0x9e3779b9) >>> 0)
    n = Math.imul(n ^ (n >>> 16), 0x21f0aaad)
    n = Math.imul(n ^ (n >>> 15), 0x735a2d97)
    return ((n ^ (n >>> 15)) >>> 0) / 4294967296
  }
}
const mix = (a, b, t) => a + (b - a) * t
const smooth = (x) => x * x * (3 - 2 * x)
const mod = (i, n) => ((i % n) + n) % n
const ridge = (x, w) => smooth(clamp(1 - Math.abs(x - Math.round(x)) / w))
const channels = (c) => [c >> 16, (c >> 8) & 255, c & 255].map((v) => v / 255)
export function noiseField(seed) {
  const rng = random(seed)
  const grid = Float32Array.from({ length: 65536 }, () => rng() - 0.5)
  return (x, y, w, h = w) => {
    x *= w
    y *= h
    const i = Math.floor(x),
      j = Math.floor(y),
      u = smooth(x - i),
      v = smooth(y - j)
    const a = mod(i, w),
      b = (a + 1) % w,
      c = mod(j, h) * 256,
      d = ((mod(j, h) + 1) % h) * 256
    return mix(mix(grid[c + a], grid[c + b], u), mix(grid[d + a], grid[d + b], u), v)
  }
}
function cells(seed, w, h) {
  const rng = random(seed)
  const sites = Array.from({ length: w * h }, () => [0.15 + 0.7 * rng(), 0.15 + 0.7 * rng(), rng()])
  const result = {}
  return (u, v) => {
    const x = u * w,
      y = v * h,
      x0 = Math.floor(x),
      y0 = Math.floor(y)
    let first = 10,
      second = 10,
      id
    for (let j = y0 - 1; j <= y0 + 1; j++) {
      const row = mod(j, h) * w
      for (let i = x0 - 1; i <= x0 + 1; i++) {
        const p = sites[row + mod(i, w)]
        const dx = i + p[0] - x,
          dy = j + p[1] - y,
          d = dx * dx + dy * dy
        if (d < first) {
          second = first
          first = d
          id = p[2]
        } else if (d < second) second = d
      }
    }
    result.id = id
    result.radius = Math.sqrt(first)
    result.edge = Math.sqrt(second) - result.radius
    return result
  }
}
// Five interleaved scalar fields. Height and roughness share feature
// positions with the pigment field. No light or occlusion enters RGB.
export function surface(recipe, seed, bedSeed = seed) {
  const { kind, base, roughness, cracks = 0, pores = 0, layers = 0, scale = 18 } = recipe
  const mid = channels(base)
  const pale = recipe.pale === undefined ? mid.map((c) => mix(c, 1, 0.36)) : channels(recipe.pale)
  const dark = recipe.dark === undefined ? mid.map((c) => c * 0.49) : channels(recipe.dark)
  const noise = noiseField(seed)
  const cell = cells(seed ^ 614, scale, kind === 'bark' ? 5 : scale)
  const grain = cells(seed ^ 1117, 60, 60)
  const tau = 2 * Math.PI
  const phase = random(seed ^ 17)()
  // Adjacent fines and gravel from one bed share strike and plate positions.
  const plates =
    recipe.plates && recipe.plates !== 'none' ? plateField(recipe, random(bedSeed ^ 0x427ad)) : null
  return (x, y, f, i) => {
    const broad = noise(x, y, 4),
      detail = noise(x, y, 19),
      grit = noise(x, y, 83) + 0.6 * noise(x, y, 187)
    const u = x + 0.046 * broad + 0.009 * detail + 0.002 * grit
    const v = y + 0.045 * noise(x, y, 5) + 0.009 * noise(x, y, 23) + 0.002 * grit
    const c = cell(u, v)
    const seam = smooth(clamp(1 - c.edge / 0.106))
    let pigment, h, rough
    if (kind === 'leaf') {
      const dx = u - Math.floor(u) - 0.5,
        span = Math.abs(dx)
      const stem = ridge(dx, 0.023)
      const branch = ridge(9 * (v + span * 0.49 + span * span * 0.35) + phase, 0.095) * (1 - 2 * span)
      const lace = 1 - smooth(clamp(grain(u, v).edge / 0.115))
      const vein = stem + 0.61 * branch + 0.18 * lace
      pigment = 0.72 * vein + 0.43 * broad + 0.25 * detail + 0.12 * grit + 0.12 * (c.id - 0.5)
      h = 0.38 + 0.24 * vein + 0.072 * detail + 0.13 * broad + 0.021 * grit
      rough = 0.16 * vein + 0.13 * grit
    } else if (kind === 'blade' || kind === 'skin') {
      const fleshy = kind === 'skin'
      const rib = Math.cos(tau * ((fleshy ? 6 : 17) * (x + 0.014 * broad) + phase))
      const fibre = noise(u, y, 71, 5)
      const spots = smooth(clamp((0.17 - c.radius) * 10)) * c.id
      pigment = 0.24 * rib + 0.46 * fibre + 0.24 * broad + 0.11 * grit + 0.55 * spots
      h = 0.48 + (fleshy ? 0.19 : 0.063) * rib + 0.12 * fibre + 0.04 * grit + 0.11 * spots
      rough = 0.11 * grit + 0.23 * spots
    } else if (kind === 'palm') {
      const scar = ridge(12 * (y + 0.034 * broad + 0.008 * detail) + phase, 0.19)
      const fibre = noise(u, v, 72, 8)
      pigment = 0.51 * broad + 0.42 * fibre + 0.21 * grit - 0.66 * scar + 0.3 * (c.id - 0.5)
      h = 0.51 + 0.14 * broad + 0.1 * grit - 0.28 * scar + 0.08 * fibre
      rough = 0.16 * grit + 0.11 * scar
    } else if (kind === 'bark') {
      const fibre = noise(u, v, 43, 6) + 0.45 * noise(u, v, 135, 12)
      const furrow = clamp(1 - c.edge / (0.11 + 0.09 * cracks))
      const split = furrow * (0.45 + 0.55 * cracks) + 0.38 * clamp(-fibre * 2)
      pigment = 0.35 * broad + 0.45 * fibre + 0.28 * grit + 0.33 * detail + 0.47 * (c.id - 0.5) - 0.64 * split
      h =
        0.54 + 0.21 * broad + 0.1 * detail + 0.16 * (c.id - 0.5) + 0.13 * fibre + 0.047 * grit - 0.39 * split
      rough = 0.18 * split + 0.21 * grit - 0.14 * fibre
    } else if (kind === 'stone' && recipe.crust === 'rope') {
      // Integer cycles and wrapped distortion keep the flow skin periodic.
      const arc = y + 0.092 * noise(x, y, 4, 2) + 0.021 * noise(x, y, 9, 4) + 0.004 * detail
      const angle = tau * (scale * arc + phase + 0.09 * noise(x, y, 6))
      const rib = (0.5 + 0.5 * Math.cos(angle + 0.41 * Math.sin(angle))) ** 0.44
      const split = seam * cracks
      pigment = 0.39 * broad + 0.19 * grit + 0.28 * (rib - 0.58) - 0.33 * split + 0.15 * detail
      h = 0.18 + 0.55 * rib + 0.095 * broad + 0.047 * grit + 0.044 * Math.sin(3 * angle) - 0.18 * split
      rough = 0.21 * (1 - rib) + 0.11 * grit + 0.11 * split
    } else if (kind === 'stone' && (recipe.crust === 'block' || recipe.crust === 'clinker')) {
      const jagged = recipe.crust === 'clinker'
      const ridge = smooth(clamp(c.edge * (jagged ? 4 : 8)))
      const chip = jagged ? Math.abs(noise(u, v, 42)) + 0.5 * Math.abs(grit) : 0.04 * grit
      const cavity = pores * smooth(clamp((0.25 - grain(u, v).radius) * 8))
      pigment =
        0.81 * (c.id - 0.5) + 0.29 * broad + 0.32 * grit + 0.49 * chip - 0.33 * cavity - 0.3 * (1 - ridge)
      h = 0.13 + ridge * (0.28 + 0.32 * c.id + 0.47 * chip) + 0.075 * broad - 0.19 * cavity + 0.045 * grit
      rough = 0.14 * (1 - ridge) + 0.23 * grit + 0.18 * cavity
    } else if (recipe.ice) {
      // Wind-scoured frost crosses blue ice. Break the cell boundaries
      // into intermittent cracks instead of outlining every grain.
      const sweep = noise(u, v + 0.04 * broad, 7, 48)
      const frost = smooth(clamp(0.45 + 1.55 * broad + 0.58 * sweep + 0.31 * detail))
      const fissure = seam * cracks * clamp(0.22 + 2.6 * noise(x, y, 7))
      pigment = 0.84 * frost + 0.16 * grit + 0.21 * sweep - 0.64 * fissure - 0.16
      h = 0.4 + 0.21 * frost + 0.11 * broad + 0.044 * sweep + 0.031 * grit - 0.19 * fissure
      rough = 0.49 * frost + 0.08 * grit
    } else if (recipe.earth) {
      const fleck = grain(u, v)
      const particle = (fleck.id - 0.5) * (recipe.grain ?? 0.5)
      const humus = noise(u, v, 9) + 0.58 * noise(u, v, 37)
      const pocket = clamp(-2 * humus - 0.31) * pores
      pigment = 0.34 * broad + 0.38 * humus + 0.48 * grit + particle - 0.48 * pocket
      h = 0.43 + 0.19 * broad + 0.11 * humus + 0.059 * grit + 0.095 * particle - 0.12 * pocket
      rough = 0.15 * grit + 0.18 * particle + 0.12 * pocket
    } else if (kind === 'gravel') {
      // A rounded crown over each grain. Cell edges truncate colliding grains.
      const size = 0.34 + 0.32 * c.id
      const dome = smooth(clamp((size - c.radius) * 3.3)) * smooth(clamp(c.edge * 5))
      const stone = dome ** (0.68 + 0.5 * (recipe.rounding ?? 0.6))
      const material = clamp(stone * 8)
      pigment =
        0.13 * broad + 0.35 * grit + 0.23 * detail + (c.id - 0.5) * 1.36 * material - 0.52 * (1 - material)
      h = 0.21 + 0.62 * stone * (0.69 + 0.31 * c.id) + 0.08 * grit + 0.09 * broad + 0.05 * detail
      rough = 0.15 * grit + 0.24 * (1 - material)
    } else {
      const g = grain(u, v)
      const streak = Math.sin(tau * (v * 9 + phase + noise(u, v, 5, 2) * (recipe.fold || 0.24)))
      const band = layers * (streak + 0.32 * Math.sin(tau * (v * 37 + phase) + streak))
      const cavity = smooth(clamp((0.055 + pores * c.id * 0.44 - c.radius) * 11)) * pores
      const fissure = seam * cracks * (0.77 + detail * 0.6)
      const grains = (recipe.grain ?? 0.38) * (g.id - 0.5)
      const facet = c.id - 0.5
      pigment =
        0.53 * broad +
        0.35 * detail +
        0.36 * grit +
        0.45 * band +
        1.35 * grains +
        0.37 * facet -
        0.42 * cavity -
        0.25 * fissure
      h =
        0.51 +
        0.25 * broad +
        0.14 * detail +
        0.062 * grit +
        0.115 * band +
        0.14 * grains +
        0.09 * facet -
        0.37 * cavity -
        0.29 * fissure
      rough = 0.21 * grit + 0.16 * grains + 0.25 * cavity + 0.16 * fissure - 0.095 * band
    }
    if (plates) {
      const p = plates(x + 0.013 * broad, y + 0.009 * detail, detail, grit)
      if (p) {
        pigment = mix(pigment, p.tone + 0.1 * pigment, p.blend)
        h = mix(h, p.height, p.blend)
        rough = mix(rough, p.rough, p.blend)
      }
    }
    const target = pigment > 0 ? pale : dark
    for (let k = 0; k < 3; k++) f[i + k] = mix(mid[k], target[k], clamp(Math.abs(pigment)))
    f[i + 3] = clamp(h)
    f[i + 4] = clamp(roughness + rough)
  }
}

// Stamp each piece across wrapped pixel addresses. Avoid clipped litter
// at the borders and keep its dimensions independent of output resolution.
export function litter(f, n, recipe, seed, allowed) {
  const rng = random(seed ^ 0x714bc)
  const leaves = recipe.litter
  const mask = n - 1
  for (let k = 0; k < recipe.count; k++) {
    let t = rng()
    const leaf = leaves.find((a) => (t -= a.weight) < 0) ?? leaves.at(-1)
    const angle = rng() * Math.PI * 2,
      cs = Math.cos(angle),
      sn = Math.sin(angle)
    const twig = rng() < (leaf.twig ?? 0.14)
    const length =
      (leaf.length
        ? Math.min(0.16, leaf.length / (2 * recipe.tileMeters)) * (0.8 + 0.4 * rng())
        : 0.023 + 0.064 * rng()) *
      n *
      (twig ? 1.4 : 1)
    const wide = twig ? 0.003 * n : length * (0.05 + 0.44 * leaf.width)
    const bend = (rng() - 0.5) * 0.39
    const cx = rng() * n,
      cy = rng() * n
    const r = Math.ceil(length * 1.23)
    const color = channels(twig ? 0x68452b : leaf.color)
    const dryness = 0.23 + 0.65 * rng()
    const hue = color.map((c, j) => mix(c, [0.73, 0.45, 0.16][j], dryness) * (0.55 + 0.64 * rng()))
    for (let y = Math.floor(cy) - r; y <= cy + r; y++)
      for (let x = Math.floor(cx) - r; x <= cx + r; x++) {
        const a = ((x - cx) * cs + (y - cy) * sn) / length
        if (Math.abs(a) > 1) continue
        const b = ((y - cy) * cs - (x - cx) * sn - bend * a * a * length) / wide
        const outline = twig ? 1 : (1 - a * a) * (0.91 + 0.07 * Math.cos(32 * a))
        if (Math.abs(b) > outline) continue
        const i = 5 * ((y & mask) * n + (x & mask))
        if (allowed && !allowed[i / 5]) continue
        const vein = clamp(1 - Math.abs(b) * 13) + 0.34 * ridge(a * 4 - Math.abs(b) * 0.69, 0.11)
        const grain = f[i + 3] - 0.5
        for (let j = 0; j < 3; j++) f[i + j] = hue[j] * (0.94 + 0.24 * vein + 0.27 * grain + 0.08 * a)
        f[i + 3] = 0.62 + 0.092 * (1 - Math.abs(b)) + 0.041 * vein + 0.15 * grain + (0.045 * k) / recipe.count
        f[i + 4] = 0.61 + 0.25 * dryness - 0.1 * vein
      }
  }
}
