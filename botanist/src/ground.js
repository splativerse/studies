import { patchSamples } from '../../materials/tiling.js'
import { defaults, stream, clamp } from '../../lithos/src/model.js'
import { fieldPreset } from '../../lithos/src/fields.js'
import { rockSurfaces, volcanicGround } from '../../lithos/src/surfaces.js'
import { groundMask } from '../../materials/ground.js'

// These are site hypotheses, not bedrock inferred from a climate code.
const deposits = {
  'River gravel': ['River boulder bar', 0.24, 0.38],
  'Desert pavement': ['River boulder bar', 0.48, 0.64],
  'Woodland till': ['River boulder bar', 0.12, 1.25],
  'Frost scree': ['River boulder bar', 0.56, 0.98],
  'Black sand': ['Basalt strand', 0.94, 2.8],
  'Basalt over tephra': ['Basalt over tephra', 0.62, 1.13],
  'Ropy lava': ['Pāhoehoe · rope folds', 0.71, 1.85],
  Clinker: ['ʻAʻā · clinker', 0.79, 1.16],
}
function estimate(e) {
  if (e.habitat === 'Palm grove') return 'Black sand'
  if (e.habitat === 'Wet meadow') return 'River gravel'
  if (e.soil === 'Rock' && e.coldestMonthC < 0) return 'Frost scree'
  if (e.code.startsWith('B') || e.wetness < 25) return 'Desert pavement'
  if (e.soil === 'Clay' && e.wetness > 62) return 'River gravel'
  return 'Woodland till'
}
export function cover(result) {
  const { settings: s, environment: e, bare, soils } = result
  const choice = s.geology === 'Site estimate' ? estimate(e) : s.geology
  if (bare === 1 || choice === 'Soil only')
    return { name: bare === 1 ? 'Permanent ice' : 'Soil only', share: 0, count: 0 }
  const [study, base, limit] = deposits[choice]
  const { params, bed } = fieldPreset(study, defaults)
  if (choice === 'Desert pavement')
    Object.assign(params, {
      world: 'Earth desert',
      material: 'Sandstone',
      joints: 74,
      bedding: 84,
      transport: 5,
      wind: 86,
      form: 29,
    })
  if (choice === 'Woodland till')
    Object.assign(params, { material: 'Granite', form: 42, exposure: 46, transport: 39 })
  if (choice === 'Frost scree')
    Object.assign(params, { material: 'Granite', stress: 98, joints: 96, transport: 2, exposure: 76 })
  const meadow = /grass/i.test(e.habitat) && choice === 'Woodland till'
  const share =
    (1 - bare) *
    Math.min(
      0.95,
      (s.stones / 50) *
        (base + (choice === 'Woodland till' ? 0.19 * (soils.Rock ?? 0) : 0)) *
        (meadow ? 0.48 : 1),
    )
  // Sand can cover most of a strand while individual boulders stay sparse.
  const count = Math.round(share * (choice === 'Black sand' ? 54 : 156))
  return { name: meadow ? 'Prairie gravel' : choice, params, bed, share, count, limit }
}

export function mineralLayers(geo) {
  if (!geo.share) return []
  if (geo.bed !== 'Local sediment') {
    const [bed] = volcanicGround(geo.bed)
    return bed.mix.map(({ recipe, weight }) => ({
      recipe: {
        ...recipe,
        scale: Math.max(2, Math.round(recipe.scale / bed.tileMeters)),
        depth: Math.min(0.14, recipe.depth * bed.tileMeters),
        tileMeters: 1,
        mineral: true,
      },
      weight: weight * geo.share,
    }))
  }
  const [stone, grains] = rockSurfaces(geo.params)
  const gravel = {
    ...stone,
    kind: 'gravel',
    label: geo.name,
    scale: 28,
    depth: 0.038,
    rounding: geo.params.transport / 100,
    mineral: true,
  }
  return [
    { recipe: gravel, weight: 0.68 * geo.share },
    { recipe: { ...grains, mineral: true }, weight: 0.32 * geo.share },
  ]
}

// A plot is a local window through the climate pool. Place stony outcrops
// first, then look for establishment sites in the actual tile mask.
export function groundPlan(result, bed, seed) {
  const geo = bed.geology
  const coast = result.environment.habitat === 'Palm grove'
  const n = result.settings.habitat === 'Grassland' ? 5 : 3
  const available = result.plots.flatMap(({ plant }, i) => (plant ? [i] : [])).slice(0, n * n)
  const plants = available.map((i) => result.plots[i].plant)
  const sizes = plants.map((p) => p.parameters.stature).sort((a, b) => a - b)
  const step = coast
    ? 7.5
    : Math.max(0.2, (sizes[Math.floor(0.75 * sizes.length)] ?? 1) * (n === 5 ? 0.46 : 0.56))
  const side = n * step
  const mask = groundMask(bed, seed)
  const at = (x, z) => {
    const taps = patchSamples(x, z, bed.tileMeters, seed)
    const { u, v } = taps.reduce((a, b) => (a.weight >= b.weight ? a : b))
    return mask.at(u, v)
  }
  const rng = stream(result.settings.seed ^ 0x718bf)
  const rocks = [],
    roots = [],
    occupied = []
  const clear = (x, z, r) => occupied.every((a) => (x - a.x) ** 2 + (z - a.z) ** 2 > (r + a.r) ** 2)
  const share = bed.mix.reduce((v, c) => v + (c.recipe.mineral ? c.weight : 0), 0)
  const count = Math.min(170, Math.round((geo.count * share) / (geo.share || 1)))
  const max = Math.min(geo.limit ?? 0, side * 0.18)
  for (let i = 0; i < count; i++) {
    const size =
      max * (i < 3 ? 0.61 + 0.39 * rng() : i < count * 0.33 ? 0.19 + 0.31 * rng() : 0.038 + 0.13 * rng())
    const r = size * 0.72
    for (let j = 0; j < 56; j++) {
      const x = (rng() - 0.5) * side,
        z = (rng() - 0.5) * side
      const patch = at(x, z)
      if (!patch.mineral || !clear(x, z, r)) continue
      if (coast && i < 3 && (Math.abs(x) < side * 0.29 || z < 0.05 * side)) continue
      const params = {
        ...geo.params,
        size: size * 1000,
        form: clamp(geo.params.form + 32 * (rng() - 0.5), 0, 100),
      }
      if (geo.name === 'Basalt over tephra' && rng() < 0.35)
        Object.assign(params, { material: 'Scoria', origin: 'Gas expansion' })
      const stone = {
        x,
        z,
        r,
        seed: Math.floor(rng() * 2 ** 32),
        params,
        turn: rng() * Math.PI * 2,
        level: i < 3 ? 4 : i < 16 ? 3 : 2,
      }
      rocks.push(stone)
      occupied.push(stone)
      break
    }
  }
  for (const [i, plant] of plants.entries()) {
    const { parameters: p, id } = plant
    const lichen = p.extension === 'Rock outcrop'
    const pick = stream(plant.seed ^ 0x473d)
    const r = lichen
      ? p.stature
      : Math.min(0.18 * step, Math.max(0.025, p.stature * (p.support >= 55 ? 0.039 : 0.08)))
    const cx = ((i % n) - (n - 1) / 2) * step
    const cz = (Math.floor(i / n) - (n - 1) / 2) * step * (coast ? 0.62 : 1) - (coast ? 0.16 * side : 0)
    let best
    for (let j = 0; j < 48; j++) {
      const x = cx + (pick() - 0.5) * step * 0.96,
        z = cz + (pick() - 0.5) * step * (coast ? 0.59 : 0.96)
      if (!clear(x, z, r)) continue
      const patch = at(x, z)
      if (patch.ice) continue
      const rock = patch.kind === 'stone' || patch.kind === 'gravel'
      if (rock && !lichen) continue
      const moist = patch.label === 'Humus' || patch.label.startsWith('Clay')
      // Ferns and sedges favor moist patches. Lichens bring their own
      // support mesh, preferentially on the exposed mineral surface.
      const score =
        pick() +
        (lichen && patch.mineral ? 3 : 0) +
        (['fern', 'sedge'].includes(id) && moist ? 2 : 0) +
        (p.support > 55 && !patch.mineral ? 1 : 0)
      if (!best || score > best.score) best = { score, x, z, r, patch: patch.label }
    }
    if (!best) continue
    const { score, ...pos } = best
    const root = { ...pos, plot: available[i], id, turn: pick() * Math.PI * 2 }
    occupied.push(root)
    roots.push(root)
  }
  return { side, rocks, roots, sampling: 'world', seed }
}
