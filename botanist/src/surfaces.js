import { addGrass } from '../../plantae/src/prairie.js'
import { ground, plantSurfaces } from '../../plantae/src/surfaces.js'
import { cover, mineralLayers, groundPlan } from './ground.js'
import { specimen } from '../../lithos/src/rock.js'
import { grow } from '../../plantae/src/grow.js'
import { instancePlant, meshPlant } from '../../plantae/src/mesh.js'
import { compose } from '../../materials/ground.js'

// Every local climate contributes substrate. Even a rare growth form
// missed by the 32 plots can contribute to the potential litter.
export function collection(result) {
  const { environment, plants, bare, settings, soils, habitats } = result
  const geology = cover(result)
  const strand = geology.name === 'Black sand'
  const soil = ground(environment)
  if (strand) Object.assign(soil, { base: 0x3b3635, label: 'Weathered basalt sand', depth: 0.009 })
  if (!plants.length) return [soil]
  const members = []
  let total = 0,
    grasses = 0
  for (const p of plants) {
    const leaf = plantSurfaces(p.parameters)[2].litter?.[0]
    if (!leaf) continue
    const grass = p.parameters.support < 30 && p.parameters.blade < 35
    if (grass) grasses += p.weight
    members.push({ ...leaf, id: p.id, weight: p.weight })
    total += p.weight
  }
  for (const m of members) m.weight /= total
  const land =
    environment.soil === 'Ice'
      ? (plants.find((p) => p.environment.habitat !== 'Nunatak') ?? plants[0]).environment
      : environment
  const density = total * (0.37 + land.wetness / 90) * (0.55 + settings.age / 100)
  const outcrop = geology.outcrop ?? 0
  const landShare = 1 - bare - outcrop
  const organic = 0.36 * total
  const components = Object.entries(soils).map(([type, weight]) => ({
    recipe: strand && type === 'Sand' ? soil : ground({ ...environment, soil: type }),
    weight:
      type === 'Ice'
        ? weight
        : (weight - (type === 'Rock' ? outcrop : 0)) * (1 - organic / Math.max(1e-8, landShare)),
  }))
  const duff = { ...ground(land), base: 0x42342b, scale: 12, grain: 0.7, label: 'Humus' }
  components.push(
    { recipe: duff, weight: Math.max(0, organic - 0.35 * grasses) },
    {
      recipe: { ...duff, label: 'Grass thatch', scale: 32, base: 0x928046, grain: 0.54 },
      weight: 0.35 * grasses,
    },
  )
  if (landShare)
    for (const c of components) if (!c.recipe.ice) c.weight *= 1 - (geology.share - outcrop) / landShare
  components.push(...mineralLayers(geology))
  // Use a wider window on a strand so the deposits do not repeat every
  // metre. Rescale the features and relative relief with the tile width.
  const tileMeters = strand ? 3 : 1
  if (strand)
    for (const c of components) {
      const r = c.recipe
      c.recipe = {
        ...r,
        base: r.label === 'Grass thatch' ? 0x544431 : r.base,
        tileMeters,
        scale: Math.min(128, Math.round(r.scale * tileMeters)),
        depth: r.depth / tileMeters,
      }
    }
  const mixed = compose(
    environment.code + ' · ' + (geology.name === 'Nunatak' ? 'Nunatak' : environment.habitat) + ' ground',
    components,
    {
      tileMeters,
      patches: geology.name === 'Nunatak' ? 2 : 4,
      count: Math.round((strand ? 134 : 202) * density * (1 - 0.89 * geology.share)),
      geology,
      litter: members,
      settings,
      habitats,
      soils,
    },
  )
  mixed.layout = groundPlan(result, mixed, settings.seed)
  const featured = plants.slice(0, 3).flatMap((p) => {
    const pair = plantSurfaces(p.parameters, grow(p.seed, p.parameters)).slice(0, 2)
    return pair.map((surface) => ({
      ...surface,
      label: p.name + ' · ' + surface.label,
      plantId: p.id,
      seed: p.seed,
    }))
  })
  return [mixed, soil, ...featured]
}

// A compact quadrat drawn from actual plots. Keep plants at metric scale.
export function arrangement(result, Group, bed = collection(result)[0]) {
  const object = new Group()
  if (!bed.layout) return { object, owned: true }
  const { side, roots, rocks } = bed.layout
  object.userData.quadrat = side
  object.userData.grove = result.environment.habitat === 'Palm grove'
  for (const { x, z, turn, seed, params, level } of rocks) {
    const rock = specimen(seed, params, level)
    rock.position.set(x, 0, z)
    rock.rotation.y = turn
    object.add(rock)
  }
  const plants = []
  const placements = roots.map((r) => [r])
  for (const spot of bed.layout.recruits ?? []) placements[spot.source].push(spot)
  for (const batch of placements) {
    const { plot, x, y = 0, z, turn } = batch[0]
    const p = result.plots[plot].plant
    const plant = grow(p.seed, p.parameters)
    plants.push(plant)
    const mesh = meshPlant(plant, true)
    if (batch.length > 1) {
      object.add(instancePlant(mesh, batch))
      continue
    }
    mesh.position.set(x, y, z)
    mesh.rotation.y = turn
    object.add(mesh)
  }
  object.userData.groundSide = side
  if (bed.layout.grass) {
    addGrass(object, plants, bed.layout.grass)
  }
  return { object, owned: true }
}
