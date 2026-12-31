import { grassForm } from './grow.js'
import { compose } from '../../materials/ground.js'
import { hosts } from './lichen.js'
import { foliageModel } from './foliage.js'
import { pigments, express } from './model.js'

const soilPalette = { Loam: 0x71533b, Clay: 0xa56a47, Sand: 0xd0aa77, Rock: 0x817967, Ice: 0xb1d9e1 }
export function ground({ soil, wetness }) {
  const ice = soil === 'Ice',
    sand = soil === 'Sand',
    rock = soil === 'Rock'
  return {
    label: soil + ' · ground',
    ice,
    kind: 'ground',
    base: soilPalette[soil],
    earth: !rock && !ice && soil !== 'Clay',
    depth: ice ? 0.017 : sand ? 0.019 : 0.046,
    scale: rock ? 9 : ice ? 6 : 22,
    cracks: ice ? 0.83 : soil === 'Clay' ? 0.91 - wetness * 0.008 : 0.31,
    grain: ice ? 0.12 : sand ? 0.8 : 0.52,
    pores: ice ? 0.04 : 0.41,
    roughness: ice ? 0.28 : 0.94 - 0.0038 * wetness,
  }
}

export function plantSurfaces(p, plant) {
  const e = plant?.env ?? express(p)
  if (hosts.includes(p.extension)) {
    const host =
      p.extension === 'Tree bark'
        ? {
            label: 'Tree bark',
            kind: 'bark',
            base: 0x845938,
            roughness: 0.85,
            scale: 16,
            depth: 0.045,
            cracks: 0.7,
          }
        : ground({ ...p, soil: 'Rock' })
    const thallus = {
      label: 'Lichen · thallus',
      kind: 'ground',
      base: plant?.mat?.base.getHex() ?? 0x94a87b,
      roughness: 0.83,
      scale: 19,
      depth: 0.026,
      grain: 0.28,
      pores: 0.25,
      cracks: 0.7,
    }
    const cover = Math.min(0.88, plant?.mat?.radius ?? 0.5)
    return [
      thallus,
      host,
      compose(
        'Lichen on ' + host.label,
        [
          { recipe: host, weight: 1 - cover },
          { recipe: thallus, weight: cover },
        ],
        { tileMeters: p.stature * 2 },
      ),
    ]
  }
  const f = plant?.foliage ?? foliageModel(p, e)
  const leafColor = plant?.leaves[0]?.color.getHex() ?? pigments[p.pigment][1]
  const stemColor = plant?.axes[0]?.color.getHex() ?? (e.wood > 0.55 ? 0x77513b : leafColor)
  const rosette = p.extension === 'Basal rosette'
  const kelp = p.extension === 'Kelp'
  const fern = p.extension === 'Pinnate fern'
  const broad = !rosette && !kelp && (fern || p.blade > 38 || f?.name === 'Small leaf') && f?.kind !== 'fan'
  const blade = {
    label: broad ? 'Leaf · branching veins' : 'Blade · parallel veins',
    kind: broad ? 'leaf' : 'blade',
    base: leafColor,
    roughness: 0.63 - p.wetness * 0.0029,
    depth: 0.013,
    scale: 23,
  }
  const stem =
    e.succulent > 0.28
      ? {
          label: 'Succulent · ribbed skin',
          kind: 'skin',
          scale: 11,
          roughness: 0.44,
          base: stemColor,
          depth: 0.027,
        }
      : e.wood > 0.5
        ? {
            label: 'Bark · ridges',
            kind: 'bark',
            base: stemColor,
            depth: 0.035 + 0.026 * e.wood,
            cracks: 0.19 + 0.008 * p.age,
            roughness: 0.84 - p.wetness * 0.001,
            scale: 16,
          }
        : { label: 'Stem · fibres', kind: 'blade', base: stemColor, roughness: 0.54, depth: 0.02 }
  if (f?.kind === 'fan') {
    blade.label = f.name === 'Coconut palm' ? 'Pinna · parallel veins' : 'Fan · parallel pleats'
    stem.kind = 'palm'
    stem.label = 'Trunk · leaf scars'
    stem.depth = 0.029
  }
  if (rosette) Object.assign(blade, { label: 'Rosette · fleshy blade', kind: 'skin' })
  if (kelp) blade.label = 'Kelp · ribbon'
  if (fern) blade.label = 'Pinna · branching veins'
  if (!p.blade)
    Object.assign(blade, {
      label: e.succulent > 0.28 ? 'Spine · fibres' : 'Stem · fibres',
      kind: 'blade',
      base: e.succulent > 0.28 ? 0xb48647 : stemColor,
    })
  // Representative detached pieces for the one-metre ground tile.
  const grass = grassForm(p, e)
  const fragment = {
    'Basal rosette': [0.16, 0.18],
    'Pinnate fern': [0.065, 0.22],
    Kelp: [0.22, 0.13],
    Cushion: [0.019, 0.33],
  }[p.extension]
  const floor = {
    ...ground(p),
    label: p.soil + (p.blade ? ' · fallen foliage' : ' · bare ground'),
    tileMeters: 1,
    count: f?.kind === 'fan' ? 24 : p.blade ? Math.round(34 + p.age * 1.25 + p.deciduous * 0.67) : 0,
    litter: p.blade
      ? [
          {
            color: leafColor,
            stemColor,
            form: grass
              ? 'grass'
              : fern
                ? 'fern'
                : f?.kind === 'needle'
                  ? 'needle'
                  : f?.kind === 'fan'
                    ? 'strip'
                    : f?.kind === 'palmate'
                      ? 'palmate'
                      : f?.name === 'Oak'
                        ? 'oak'
                        : f?.name === 'Birch'
                          ? 'birch'
                          : 'leaf',
            weight: 1,
            width: grass ? 0.015 : f?.kind === 'fan' ? 0.06 : (fragment?.[1] ?? f?.width ?? p.blade / 100),
            length: grass
              ? Math.min(0.095, e.reach * 0.27)
              : f?.kind === 'fan'
                ? 0.135
                : (fragment?.[0] ?? f?.length ?? null),
            twig: grass ? 0 : f?.kind === 'fan' ? 0.03 : 0.21 * e.wood,
          },
        ]
      : [],
  }
  return [...(e.succulent > 0.28 || p.blade <= 5 ? [stem, blade] : [blade, stem]), floor]
}

export function plantBed(members, settings = {}) {
  const focal = members[0].plant
  const p = focal.parameters
  if (focal.mat) return plantSurfaces(p, focal)[2]
  const soil = ground(p)
  const litter = []
  let total = 0,
    stock = 0
  for (const { plant, pools } of members) {
    const floor = plantSurfaces(plant.parameters, plant)[2]
    const leaf = floor.litter[0]
    const mass = pools?.reduce((s, v) => s + v.surface, 0) ?? 0
    const turnover = pools?.reduce((s, v) => s + v.input, 0) ?? 0
    const retained = mass / (mass + turnover + 1e-12)
    stock += retained
    if (!leaf) continue
    const weight = floor.count * (1 + retained) * Math.max(0.005, plant.crown.radius ** 2)
    litter.push({ ...leaf, weight, seed: plant.seed })
    total += weight
  }
  for (const l of litter) l.weight /= total
  const cover = Math.min(
    0.85,
    (litter.length ? 0.12 : 0) + (0.5 * stock) / members.length + p.wetness * 0.001,
  )
  const organic = {
    ...soil,
    label: 'Organic soil',
    base: 0x493727,
    scale: 15,
    pores: 0.69,
    grain: 0.41,
    cracks: 0.26,
  }
  const parts = [
    { recipe: soil, weight: 1 - cover },
    { recipe: organic, weight: cover },
  ]
  return compose((settings.mode ?? 'Solo') + ' · ' + p.soil + ' floor', parts, {
    litter,
    count:
      focal.foliage?.kind === 'fan'
        ? Math.round(24 + (50 * stock) / members.length)
        : litter.length
          ? Math.round((38 + p.age * 1.3 + p.deciduous * 0.65) * (1 + stock / members.length))
          : 0,
    settings,
    seeds: members.map((m) => m.plant.seed),
  })
}
