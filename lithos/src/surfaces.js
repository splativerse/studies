import { compose } from '../../materials/ground.js'
import { derive } from './model.js'

function tint(a, b, t) {
  let result = 0
  for (const shift of [0, 8, 16]) {
    const channel = (c) => (c >>> shift) & 255
    result |= Math.round(channel(a) * (1 - t) + channel(b) * t) << shift
  }
  return result
}
export function rockSurfaces(p) {
  const e = derive(p)
  const { material, origin, r, w } = e
  const glossy = ['Glass', 'Water ice', 'Iron nickel'].includes(material)
  const color = (c) => tint(c, w.tint, e.coat)
  const stone = {
    label: material + ' · ' + origin,
    kind: 'stone',
    base: color(r.base),
    pale: color(r.pale),
    dark: color(r.dark),
    metalness: material === 'Iron nickel' ? 0.64 : 0,
    scale: Math.round(29 - 0.21 * p.fabric),
    depth: 0.016 + 0.26 * e.relief,
    grain: r.grain,
    roughness: (glossy ? 0.32 : 0.79) + e.coat * 0.2 - e.roll * 0.13,
    cracks: Math.min(1, 0.52 * e.joint + 0.68 * e.cracks + 0.48 * e.scars),
    pores: e.pores,
    layers: e.layers,
    fold: origin === 'Metamorphism' ? 1.65 : 0.21,
  }
  const crust = { 'Rope folds': 'rope', 'Clinker breakup': 'clinker', 'Block fracture': 'block' }[origin]
  if (crust) {
    stone.crust = crust
    if (crust === 'rope') stone.roughness = 0.49
  }
  if (['Sandstone', 'Limestone', 'Gneiss', 'Granite', 'Basalt', 'Andesite'].includes(material)) {
    stone.plates = e.plates
    stone.cleavage = e.cleavage
    stone.rounding = e.rounding
  }
  const aggregate = {
    ...stone,
    label: material + ' · loose grains',
    kind: 'ground',
    grain: 0.84,
    scale: 46,
    layers: 0.07,
    cracks: 0.79,
    depth: 0.019,
    roughness: glossy ? 0.54 : 0.92,
  }
  return p.size < 2 ? [aggregate, stone] : [stone, aggregate]
}

// Both the survey and the physical deposit use the same weathered parent
// material, sorting law, rounding and roughness for their fines and clasts.
export function sedimentLayers(params, sorting, fill = 0, area = 1, surfaces = rockSurfaces(params)) {
  const e = derive(params)
  const gravel = 0.43 + 0.003 * sorting + 0.0015 * fill
  const grains = surfaces.find((s) => s.kind === 'ground')
  const clasts = {
    ...surfaces.find((s) => s.kind === 'stone'),
    kind: 'gravel',
    label: e.material + ' · gravel',
    rounding: e.rounding,
    scale: Math.round(34 - 0.13 * sorting),
    depth: 0.041,
    roughness: grains.roughness - 0.17 * e.roll,
  }
  return [
    { recipe: grains, weight: area * (1 - gravel) },
    { recipe: clasts, weight: area * gravel },
  ]
}

// Projected area proxy from the displayed deposit, including smaller fills.
export function bedSurfaces(p, deposit) {
  const populations = new Map()
  const members = deposit ? deposit.children.map((m) => m.userData.params) : [p]
  const sorting = deposit?.userData.sorting ?? 50
  const fill = deposit?.userData.fill ?? 0
  for (const item of members) {
    const id = derive(item).material
    if (!populations.has(id)) populations.set(id, { params: item, area: 0, count: 0 })
    const pop = populations.get(id)
    pop.area += item.size ** 2
    pop.count++
  }
  const parts = []
  const extras = []
  for (const { area, params } of populations.values()) {
    const surfaces = rockSurfaces(params)
    parts.push(...sedimentLayers(params, sorting, fill, area, surfaces))
    extras.push(...surfaces)
  }
  const context = {
    sorting,
    fill,
    populations: [...populations].map(([material, { area, count }]) => ({ material, count, areaMm2: area })),
    source: deposit?.userData ?? { params: p },
  }
  const substrate = deposit?.userData.bed
  if (substrate && substrate !== 'Local sediment') {
    const [bed, ...layers] = volcanicGround(substrate, context)
    return [bed, ...layers, ...extras]
  }
  const plated = parts.some((c) => c.recipe.plates && c.recipe.plates !== 'none')
  // A unique larger outcrop spans multiple blocks. Preserve the size of
  // the fines while making room for substantially wider plate exposures.
  const outcrop = plated && deposit?.userData.composition && p.size > 310
  const tileMeters = Math.min(outcrop ? 4.8 : 1.25, p.size * 0.004)
  if (outcrop)
    for (const part of parts) {
      const r = part.recipe
      part.recipe = {
        ...r,
        scale: Math.min(128, Math.round((r.scale * tileMeters) / 1.25)),
        plateDensity: Math.sqrt(tileMeters / 1.25),
        depth: (r.depth * 1.25) / tileMeters,
      }
    }
  const bed = compose(
    (deposit ? 'Deposit' : 'Sample') + (plated ? ' · plates and fines' : ' · gravel and fines'),
    parts,
    {
      // Keep grit below cobble scale under even a 64 m block.
      tileMeters,
      patches: outcrop ? 11 : 6,
      ...context,
    },
  )
  return [bed, ...extras]
}

// The matrix can predate the loose blocks. Its grain size and constituent
// fractions are independent of the area covered by those blocks.
export function volcanicGround(name, context) {
  const ash = {
    label: 'Volcanic ash',
    kind: 'ground',
    base: 0x605854,
    pale: 0x8e8179,
    dark: 0x383130,
    scale: 94,
    grain: 0.92,
    roughness: 0.94,
    depth: 0.009,
    pores: 0.07,
    cracks: 0.13,
  }
  // Quenched basaltic grains at the waterline. Individual grains
  // are below the useful mesh resolution of a beach-scale scene.
  const black = {
    ...ash,
    label: 'Black basalt sand',
    base: 0x29272b,
    pale: 0x564f48,
    dark: 0x0f1013,
    roughness: 0.71,
    depth: 0.005,
    cracks: 0,
    pores: 0,
    grain: 0.74,
  }
  const lapilli = {
    label: 'Basaltic lapilli',
    kind: 'gravel',
    base: 0x444247,
    pale: 0x726e6b,
    dark: 0x151317,
    roughness: 0.86,
    scale: 41,
    rounding: 0.15,
    depth: 0.025,
  }
  const cinders = {
    ...lapilli,
    label: 'Oxidized scoria',
    scale: 35,
    base: 0x52372e,
    pale: 0x986351,
    dark: 0x2f211f,
    depth: 0.038,
  }
  const basalt = {
    kind: 'stone',
    base: 0x393b40,
    dark: 0x18161b,
    pale: 0x86888c,
    roughness: 0.59,
    depth: 0.079,
    pores: 0.25,
    cracks: 0.3,
  }
  const rope = { ...basalt, label: 'Pāhoehoe skin', crust: 'rope', scale: 16 }
  const clinker = {
    ...basalt,
    label: 'ʻAʻā clinker',
    crust: 'clinker',
    pores: 0.81,
    scale: 13,
    roughness: 0.89,
    depth: 0.11,
  }
  const block = {
    ...basalt,
    label: 'Andesite plates',
    plates: 'slabs',
    crust: 'block',
    base: 0x595454,
    pale: 0xb9ada1,
    scale: 7,
    roughness: 0.78,
  }
  const [tileMeters, layers] = {
    'Black sand': [
      1,
      [
        [black, 0.84],
        [{ ...lapilli, label: 'Basalt shingle', scale: 39, depth: 0.015 }, 0.13],
        [{ ...black, label: 'Glass-rich sand', base: 0x17181c, roughness: 0.49 }, 0.03],
      ],
    ],
    'Ash & lapilli': [
      1.2,
      [
        [ash, 0.6],
        [lapilli, 0.29],
        [cinders, 0.11],
      ],
    ],
    'Ropy crust': [
      2.4,
      [
        [rope, 0.86],
        [clinker, 0.09],
        [{ ...lapilli, scale: 70 }, 0.05],
      ],
    ],
    'Clinker rubble': [
      1.6,
      [
        [clinker, 0.68],
        [cinders, 0.21],
        [ash, 0.11],
      ],
    ],
    'Fractured crust': [
      3.2,
      [
        [block, 0.63],
        [clinker, 0.21],
        [{ ...lapilli, scale: 84 }, 0.16],
      ],
    ],
  }[name]
  const parts = layers.map(([recipe, weight]) => ({ recipe: { ...recipe, tileMeters }, weight }))
  const bed = compose(name, parts, { tileMeters, patches: name === 'Ash & lapilli' ? 8 : 4, ...context })
  return [bed, ...parts.map((c) => c.recipe)]
}
