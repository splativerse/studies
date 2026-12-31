import { litterStyles } from './litter.js'
import { plateStyles } from './plates.js'
import { patchSamples } from './tiling.js'
import { clamp, noiseField, surface } from './surface.js'

// Weights describe area, while "layers" on a stone is bedding intensity.
// Keep the component recipes intact so a consumer can bake each independently.
export function compose(
  label,
  components,
  { tileMeters = 1, patches = 4, litter = [], count = 0, ...context } = {},
) {
  const parts = components.filter((c) => c.weight > 0)
  if (!parts.length) throw Error('Ground requires at least one material')
  const total = parts.reduce((a, b) => a + b.weight, 0)
  const mix = parts.map(({ recipe, weight }) => ({ recipe, weight: weight / total }))
  return {
    kind: 'ground',
    label,
    base: mix[0].recipe.base,
    tileMeters,
    patches,
    depth: Math.max(...mix.map((c) => c.recipe.depth)),
    mix,
    litter,
    ...(litter.length ? { litterStyle: 'pockets' } : {}),
    count,
    ...context,
  }
}

// Estimate the distribution once per tile. Uniform ranks make the requested
// fractions stable across seeds. Blend only the two sides of a boundary.
export function groundMask(recipe, seed) {
  const noise = noiseField(seed ^ 0x389f11)
  const w = recipe.patches
  const field = (x, y) =>
    noise(x, y, w) + 0.44 * noise(x, y, 3 * w) + 0.19 * noise(x, y, 8 * w) + 0.07 * noise(x, y, 16 * w)
  const cdf = new Float32Array(1025)
  const bin = (x, y) => clamp(0.5 + 0.56 * field(x, y)) * 1023
  for (let y = 0; y < 96; y++) for (let x = 0; x < 96; x++) cdf[Math.floor(bin(x / 96, y / 96)) + 1]++
  let sum = 0
  for (let i = 0; i < cdf.length; i++) {
    sum += cdf[i]
    cdf[i] = sum / 9216
  }
  const total = recipe.mix.reduce((n, c) => n + c.weight, 0)
  if (!(total > 0)) throw Error('Select a ground component')
  let end = 0
  const sources = recipe.mix
    .map(({ recipe: r, weight }, i) => {
      const start = end
      end += weight / total
      return {
        start,
        end,
        repeat: r.repeat ?? 1,
        recipe: r,
        index: i,
        scale: r.depth / recipe.depth,
        ice: r.ice,
      }
    })
    .filter((a) => a.end > a.start)
  const hit = {}
  function locate(x, y) {
    const u = bin(x, y),
      j = Math.floor(u)
    const rank = cdf[j] + (cdf[j + 1] - cdf[j]) * (u - j)
    let k = 0
    while (k < sources.length - 1 && rank > sources[k].end) k++
    hit.rank = rank
    hit.k = k
    return hit
  }
  const at = (x, y) => sources[locate(x, y).k].recipe
  // Discrete features use the dominant sample of the same blend as the GPU.
  function worldAt(x, z) {
    const taps = patchSamples(x, z, recipe.tileMeters, seed)
    const { u, v } = taps.reduce((a, b) => (a.weight >= b.weight ? a : b))
    return at(u, v)
  }
  return { sources, locate, at, worldAt }
}
export function groundField(recipe, seed) {
  const { sources, locate } = groundMask(recipe, seed)
  for (const s of sources) s.sample = surface(s.recipe, (seed + Math.imul(s.index, 0x531d9)) >>> 0, seed)
  const temp = new Float32Array(5)
  function read(s, x, y, f, i) {
    s.sample(x * s.repeat, y * s.repeat, f, i)
    f[i + 3] = 0.5 + (f[i + 3] - 0.5) * s.scale
  }
  return (x, y, f, i) => {
    const { rank, k } = locate(x, y)
    const a = sources[k]
    read(a, x, y, f, i)
    const d = rank - a.start < a.end - rank ? -1 : 1
    const b = sources[k + d]
    if (b) {
      const width = Math.min(0.033, (a.end - a.start) * 0.5, (b.end - b.start) * 0.5)
      const t = 0.5 * (1 - (d < 0 ? rank - a.start : a.end - rank) / width)
      if (t > 0) {
        read(b, x, y, temp, 0)
        const blend = t * t * (3 - 2 * t)
        for (let c = 0; c < 5; c++) f[i + c] += (temp[c] - f[i + c]) * blend
      }
    }
    return !a.ice && !a.recipe.outcrop
  }
}

// Exchange ground without importing another study's geometry or generator.
// Restrict the file to bounded, scalar surface recipes and litter stamps.
export function blendGround(base, manifest) {
  const other = manifest?.tiles?.find((t) => Array.isArray(t.recipe?.mix))?.recipe
  const fail = () => {
    throw Error('Choose recipe.json from a ground ZIP with compatible tile scale.')
  }
  const number = (v, min, max) => Number.isFinite(v) && v >= min && v <= max
  if (
    !other ||
    !number(other.tileMeters, base.tileMeters / 16, base.tileMeters * 16) ||
    !other.mix.length ||
    base.mix.length + other.mix.length > 20 ||
    !Array.isArray(other.litter) ||
    (other.litterStyle !== undefined && !Object.hasOwn(litterStyles, other.litterStyle)) ||
    other.litter.length + base.litter.length > 100 ||
    !number(other.count, 0, 600)
  )
    fail()
  let sum = 0
  for (const { recipe: r, weight } of other.mix) {
    if (
      !r ||
      !['stone', 'ground', 'gravel', 'bark'].includes(r.kind) ||
      typeof r.label !== 'string' ||
      (r.plates !== undefined && !Object.hasOwn(plateStyles, r.plates)) ||
      !number(weight, 0, 1) ||
      !Number.isInteger(r.scale) ||
      !number(r.scale, 1, 128) ||
      !number(r.plateDensity ?? 1, 1, 2) ||
      !number(r.cleavage ?? 0.5, 0, 1) ||
      !number(r.roughness, 0, 2) ||
      !number(r.depth, 0.0001, 1) ||
      !number(r.base, 0, 0xffffff) ||
      !Number.isInteger(r.repeat ?? 1) ||
      !number(r.repeat ?? 1, 1, 16)
    )
      fail()
    for (const key of ['grain', 'pores', 'cracks', 'layers', 'fold', 'rounding', 'metalness'])
      if (!number(r[key] ?? 0, 0, 4)) fail()
    sum += weight
  }
  if (Math.abs(sum - 1) > 1e-6) fail()
  for (const leaf of other.litter)
    if (
      !number(leaf.width, 0, 2) ||
      !number(leaf.stemColor ?? 0, 0, 0xffffff) ||
      !number(leaf.weight, 0, 1) ||
      !number(leaf.color, 0, 0xffffff) ||
      !number(leaf.length ?? 0, 0, 10) ||
      !number(leaf.twig ?? 0, 0, 1)
    )
      fail()
  const tileMeters = Math.max(base.tileMeters, other.tileMeters)
  const parts = [],
    leaves = []
  let count = 0
  for (const bed of [base, other]) {
    const repeats = Math.round(tileMeters / bed.tileMeters)
    for (const { recipe, weight } of bed.mix) {
      const repeat = (recipe.repeat ?? 1) * repeats
      if (repeat > 16) fail()
      parts.push({ recipe: { ...recipe, repeat, depth: recipe.depth / repeats }, weight: weight / 2 })
    }
    const stamps = bed.count * repeats ** 2 * 0.5
    for (const leaf of bed.litter) leaves.push({ ...leaf, weight: leaf.weight * stamps })
    count += stamps
  }
  for (const l of leaves) l.weight /= count || 1
  return compose('Combined ground', parts, {
    tileMeters,
    patches: base.patches,
    count: Math.min(600, Math.round(count)),
    litter: leaves,
    litterStyle: base.litterStyle ?? other.litterStyle,
  })
}
