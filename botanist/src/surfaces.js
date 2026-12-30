import { ground, plantSurfaces } from '../../plantae/src/surfaces.js'
import { grow } from '../../plantae/src/grow.js'

// Material shares use the whole distribution, including rare forms
// which may not occur in this particular group of 32 plots.
export function collection({ environment, plants, bare, settings }) {
  const soil = ground(environment)
  if (!plants.length) return [soil]
  // Ice can dominate the mean even while a few sites support vegetation.
  const land = environment.soil === 'Ice' ? plants[0].environment : environment
  const floor = ground(land)
  const members = plants.map((plant) => {
    const surfaces = plantSurfaces(plant.parameters)
    const [leaf] = surfaces.at(-1).litter
    return { ...leaf, id: plant.id, weight: plant.weight / (1 - bare) }
  })
  const density = (1 - bare) * (land.wetness / 65) * (0.55 + settings.age / 100)
  const mixed = {
    ...floor,
    label: environment.code + ' · mixed litter on ' + land.soil.toLowerCase(),
    count: Math.round(202 * density),
    litter: members,
  }
  const featured = plants.slice(0, 3).flatMap((p) => {
    const pair = plantSurfaces(p.parameters, grow(p.seed, p.parameters)).slice(0, 2)
    return pair.map((surface) => ({
      ...surface,
      label: p.name + ' · ' + surface.label,
      plantId: p.id,
      seed: p.seed,
    }))
  })
  return mixed.count ? [mixed, soil, ...featured] : [soil, ...featured]
}
