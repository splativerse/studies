import { ground, plantSurfaces } from '../../plantae/src/surfaces.js'
import { grow, randomStream } from '../../plantae/src/grow.js'
import { meshPlant } from '../../plantae/src/mesh.js'
import { compose } from '../../materials/ground.js'

// Every local climate contributes substrate. Even a rare growth form
// missed by the 32 plots can contribute to the potential litter.
export function collection({ environment, plants, bare, settings, soils, habitats }) {
  const soil = ground(environment)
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
  const land = environment.soil === 'Ice' ? plants[0].environment : environment
  const density = total * (0.37 + land.wetness / 90) * (0.55 + settings.age / 100)
  const organic = 0.36 * total
  const components = Object.entries(soils).map(([type, weight]) => ({
    recipe: ground({ ...environment, soil: type }),
    weight: type === 'Ice' ? weight : weight * (1 - organic / Math.max(1e-8, 1 - bare)),
  }))
  const duff = { ...ground(land), base: 0x42342b, scale: 12, grain: 0.7, label: 'Humus' }
  components.push(
    { recipe: duff, weight: Math.max(0, organic - 0.35 * grasses) },
    {
      recipe: { ...duff, label: 'Grass thatch', scale: 32, base: 0x928046, grain: 0.54 },
      weight: 0.35 * grasses,
    },
  )
  const mixed = compose(environment.code + ' · ' + environment.habitat + ' ground', components, {
    count: Math.round(202 * density),
    litter: members,
    settings,
    habitats,
    soils,
  })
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
export function arrangement(result, Group) {
  const object = new Group()
  const rand = randomStream(result.settings.seed ^ 0xa762)
  const open = result.settings.habitat === 'Grassland'
  const n = open ? 5 : 3
  const selected = result.plots.filter((p) => p.plant).slice(0, n * n)
  const plants = selected.map(({ plant: p }) => grow(p.seed, p.parameters))
  const radii = plants.map((p) => p.crown.radius).sort((a, b) => a - b)
  const step = Math.max(0.1, (radii[Math.floor(0.75 * radii.length)] ?? 0) * (open ? 0.78 : 1.38))
  for (const [i, plant] of plants.entries()) {
    const mesh = meshPlant(plant, true)
    mesh.position.set(
      ((i % n) - (n - 1) / 2 + 0.6 * (rand() - 0.5)) * step,
      0,
      (Math.floor(i / n) - (n - 1) / 2 + 0.6 * (rand() - 0.5)) * step,
    )
    mesh.rotation.y = rand() * Math.PI * 2
    object.add(mesh)
  }
  return { object, owned: true }
}
