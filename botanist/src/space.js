import { toleratesShade } from './model.js'
import { grow, randomStream } from '../../plantae/src/grow.js'
import { grassPatch, prairieGrass } from '../../plantae/src/prairie.js'

// A base must stay clear at every height. A crown competes most strongly
// with neighbours at its own height. All distances here are in metres.
export function footprint({ seed, parameters: p, id }, step) {
  const plant = grow(seed, p)
  const { crown, env, mat } = plant
  const grass = prairieGrass(p, env)
  const height = Math.max(0.01, crown.height)
  const woody = p.support >= 55 && !mat
  const r = mat
    ? p.stature
    : grass
      ? Math.max(0.003, 0.028 * env.reach)
      : Math.min(0.18 * step, Math.max(0.012, p.stature * (woody ? 0.039 : 0.06)))
  const radius = Math.max(r, crown.radius)
  const spacing = grass ? 0.105 : mat ? 1 : woody ? 0.67 : 0.36
  const claim = Math.max(r, radius * spacing * (1 + 0.45 * (1 - env.water)))
  const shade = toleratesShade(id)
  const layer = height > 3 ? 'canopy' : height > 0.6 ? 'understory' : 'ground'
  // Limit extra geometry on dense woody sprays and highly divided forms.
  const f = plant.foliage
  const detail = f?.kind === 'needle' && plant.leaves.length <= 1500
  const cost =
    0.6 +
    plant.axes.length * 0.025 +
    plant.leaves.length * (f?.kind === 'fan' ? 0.18 : detail ? 0.08 : f ? 0.021 : 0.002)
  return { r, radius, claim, height, shade, layer, grass, cost, reach: env.reach, water: env.water }
}

export const shadeRadius = (plant) => 0.52 * plant.radius
export const sameHeight = (low, high) => low.height >= 0.45 * high.height

export function compatible(a, b) {
  const d2 = (a.x - b.x) ** 2 + (a.z - b.z) ** 2
  if (d2 <= (a.r + b.r) ** 2) return false
  if (!a.claim || !b.claim) return true // stone
  const [low, high] = a.height < b.height ? [a, b] : [b, a]
  if (sameHeight(low, high)) return d2 > (low.claim + high.claim) ** 2
  // Dappled margins admit sun-loving plants. Shade-tolerant forms can
  // enter the interior of a taller crown, right up to the protected base.
  return low.shade || d2 > (shadeRadius(high) + low.r) ** 2
}

export function suitable(patch, plant, nunatak) {
  if (patch.ice || (nunatak && !patch.outcrop)) return false
  return plant.parameters.extension === 'Rock outcrop' || (patch.kind !== 'stone' && patch.kind !== 'gravel')
}

export function populate(layout, result, at, prairie) {
  const { roots, rocks, side, seed } = layout
  const occupied = [...roots, ...rocks]
  const free = (spot) => occupied.every((o) => compatible(spot, o))
  const coast = result.environment.habitat === 'Palm grove'
  const rng = randomStream(seed ^ 0xfca513)
  if (prairie) {
    const sources = roots.flatMap((root, index) => (root.grass ? [{ ...root, index }] : []))
    // A fixed trial order lets the slider add neighbours without moving
    // any already established clumps.
    const candidates = grassPatch(seed, side, sources, 150)
    const grass = (layout.grass = [])
    const n = Math.round((candidates.length * result.settings.grassDensity) / 150)
    for (let i = 0; i < n; i++) {
      const j = i + Math.floor(rng() * (candidates.length - i))
      const p = candidates[j]
      candidates[j] = candidates[i]
      const parent = roots[p.source]
      const spot = { ...parent, ...p }
      if (!free(spot) || !suitable(at(p.x, p.z), result.plots[parent.plot].plant)) continue
      occupied.push(spot)
      grass.push({ ...p, r: parent.r, claim: parent.claim })
    }
    // Disperse forbs near established parents. Give grasses first claim
    // so changing flower density never rearranges the existing sward.
    const flowers = (layout.recruits = [])
    const parents = roots.flatMap((root, source) => (['forb', 'annual'].includes(root.id) ? [source] : []))
    const disperse = randomStream(seed ^ 0x9b31)
    for (let i = 0; i < 48 && flowers.length < 48; i++) {
      for (const source of parents) {
        const parent = roots[source]
        const angle = disperse() * Math.PI * 2
        const distance = parent.claim * 2 + disperse() ** 2 * side * 0.34
        const x = parent.x + Math.cos(angle) * distance
        const z = parent.z + Math.sin(angle) * distance
        if (Math.max(Math.abs(x), Math.abs(z)) + parent.r > side / 2) continue
        const spot = { ...parent, x, z }
        if (!free(spot)) continue
        const patch = at(x, z)
        if (!suitable(patch, result.plots[parent.plot].plant, false)) continue
        occupied.push(spot)
        flowers.push({ source, x, z, turn: disperse() * 2 * Math.PI, patch: patch.label })
        if (flowers.length === 48) break
      }
    }
    flowers.length = Math.round((flowers.length * result.settings.flowerDensity) / 150)
    return
  }

  const recruits = (layout.recruits = [])
  const density = result.settings.density
  if (!density) return
  // Use only successfully established local forms. A bark colony or a
  // climbing vine needs a host that this ground sampler cannot supply.
  const sources = roots.flatMap((root, source) => {
    const { plant, environment } = result.plots[root.plot]
    if (['Tree bark', 'Twining'].includes(plant.parameters.extension)) return []
    const nunatak = environment.habitat === 'Nunatak'
    const moisture = 0.18 + 0.82 * root.water
    const trials = Math.min(230, Math.max(4, (0.9 * side ** 2) / (root.claim ** 2 * roots.length)))
    return [{ root, source, plant, nunatak, trials: trials * moisture }]
  })
  // Interleave attempts from different parents. Keep dry sites more open
  // and sample both nearby dispersal and the rest of the plot.
  const attempts = []
  for (const source of sources) {
    const offset = rng()
    for (let i = 0; i + offset < source.trials * 1.5; i++)
      attempts.push({ time: (i + offset) / source.trials, source })
  }
  attempts.sort((a, b) => a.time - b.time)
  let budget = 1040
  for (const {
    source: { root, source, plant, nunatak },
  } of attempts) {
    if (recruits.length >= 600) break
    if (root.cost > budget) continue
    const local = rng() < (root.layer === 'canopy' ? 0.2 : 0.67)
    const angle = 2 * Math.PI * rng()
    const distance = root.claim * 2 + Math.sqrt(rng()) * Math.min(side * 0.38, root.radius * 5)
    const x = local ? root.x + Math.cos(angle) * distance : (rng() - 0.5) * side
    const z = local ? root.z + Math.sin(angle) * distance : (rng() - 0.5) * side
    if (Math.max(Math.abs(x), Math.abs(z)) + root.r > side / 2 || (coast && z >= side * 0.2)) continue
    const spot = { ...root, x, z }
    if (!free(spot)) continue
    const patch = at(x, z)
    if (!suitable(patch, plant, nunatak)) continue
    if (root.attachment && !patch.mineral) continue
    const wet = patch.label === 'Humus' || patch.label.startsWith('Clay')
    if (['fern', 'sedge'].includes(plant.id) && !wet && rng() > 0.58) continue
    occupied.push(spot)
    recruits.push({ source, x, z, y: root.y ?? 0, turn: 2 * Math.PI * rng(), patch: patch.label })
    budget -= root.cost
  }
  // Use a prefix of accepted placements so density stays responsive
  // even in plots that run out of suitable space or geometry budget.
  recruits.length = Math.round((recruits.length * density) / 150)
}
