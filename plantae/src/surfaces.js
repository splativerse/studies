import { pigments, express } from './model.js'

const soilPalette = { Loam: 0x71533b, Clay: 0xa56a47, Sand: 0xd0aa77, Rock: 0x817967, Ice: 0xb1d9e1 }
export function ground({ soil, wetness }) {
  const ice = soil === 'Ice',
    sand = soil === 'Sand',
    rock = soil === 'Rock'
  return {
    label: soil + ' · ground',
    kind: 'ground',
    base: soilPalette[soil],
    depth: ice ? 0.017 : sand ? 0.019 : 0.046,
    scale: rock ? 9 : 22,
    cracks: ice ? 0.83 : soil === 'Clay' ? 0.91 - wetness * 0.008 : 0.31,
    grain: ice ? 0.12 : sand ? 0.8 : 0.52,
    pores: ice ? 0.04 : 0.41,
    roughness: ice ? 0.28 : 0.94 - 0.0038 * wetness,
  }
}

export function plantSurfaces(p, plant) {
  const e = plant?.env ?? express(p)
  const leafColor = plant?.leaves[0]?.color.getHex() ?? pigments[p.pigment][1]
  const stemColor = plant?.axes[0]?.color.getHex() ?? (e.wood > 0.55 ? 0x77513b : leafColor)
  const broad = p.blade > 38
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
  const floor = {
    ...ground(p),
    label: p.soil + ' · fallen foliage',
    count: Math.round(34 + p.age * 1.25 + p.deciduous * 0.67),
    litter: [{ color: leafColor, weight: 1, width: p.blade / 100 }],
  }
  return [...(e.succulent > 0.28 || p.blade <= 5 ? [stem, blade] : [blade, stem]), floor]
}
