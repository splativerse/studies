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
  const gravel = 0.43 + 0.003 * sorting + 0.0015 * fill
  const extras = []
  for (const [material, { area, params, count }] of populations) {
    const e = derive(params)
    const surfaces = rockSurfaces(params)
    const grains = surfaces.find((s) => s.kind === 'ground')
    const stone = surfaces.find((s) => s.kind === 'stone')
    const clasts = {
      ...stone,
      kind: 'gravel',
      label: material + ' · gravel',
      rounding: e.rounding,
      scale: Math.round(34 - 0.13 * sorting),
      depth: 0.041,
      roughness: grains.roughness - 0.17 * e.roll,
    }
    parts.push({ recipe: grains, weight: area * (1 - gravel) }, { recipe: clasts, weight: area * gravel })
    extras.push(...surfaces)
  }
  const bed = compose((deposit ? 'Deposit' : 'Sample') + ' · gravel and fines', parts, {
    tileMeters: p.size * 0.004,
    patches: 6,
    sorting,
    fill,
    populations: [...populations].map(([material, { area, count }]) => ({ material, count, areaMm2: area })),
    source: deposit?.userData ?? { params: p },
  })
  return [bed, ...extras]
}
