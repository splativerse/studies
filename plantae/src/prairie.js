import { InstancedMesh, Matrix4 } from 'three'
import { grassForm, randomStream } from './grow.js'
import { clamp } from './model.js'
import { meshPlant } from './mesh.js'

export function prairieGrass(p, env) {
  return (
    grassForm(p, env) && ['Upright', 'Runner', 'Rhizome'].includes(p.extension) && p.foliage === 'Automatic'
  )
}

// Dimensions come from each original shoot system. A placement adds a
// vegetative repeat, never a new independently simulated survey plot.
export function grassPatch(seed, side, founders, density = 100, canRoot = () => true) {
  if (!density || !founders.length) return []
  const rng = randomStream(seed ^ 0x764a3b)
  const mean = (fn) => founders.reduce((sum, f) => sum + fn(f), 0) / founders.length
  const area = mean((f) => f.reach ** 2)
  const vigor = clamp(mean((f) => f.water) * 2.8)
  // The candidate grid stays fixed as density changes. The two scales
  // of jitter leave irregular gaps between patches of related shoots.
  const cells = Math.min(28, Math.ceil(Math.sqrt((20 * side ** 2) / area)))
  const spots = []
  for (let i = 0; i < cells; i++)
    for (let j = 0; j < cells; j++) {
      const u = (i + rng()) / cells,
        v = (j + rng()) / cells
      const x = side * (u - 0.5),
        z = side * (v - 0.5)
      const turn = rng() * 2 * Math.PI
      const draw = rng()
      const scatterX = (rng() - 0.5) * 0.16 * side
      const scatterZ = (rng() - 0.5) * 0.16 * side
      // Choose a local parent, with a fuzzy boundary between colonies.
      let best = Infinity,
        source
      for (const f of founders) {
        const d = (x + scatterX - f.x) ** 2 + (z + scatterZ - f.z) ** 2
        if (d < best) {
          source = f.index
          best = d
        }
      }
      const openness = 0.78 + 0.22 * Math.cos(17 * u + Math.sin(18 * v)) * Math.sin(12 * v)
      if (draw < (density / 150) * vigor * openness && canRoot(x, z)) spots.push({ source, x, z, turn })
    }
  return spots
}

// Share each founder's geometry across a colony. Keep the actual blades,
// with fewer stem rings on the repeats. Instancing survives GLB export.
export function addGrass(group, plants, spots) {
  const batches = new Map()
  for (const p of spots) {
    if (!batches.has(p.source)) batches.set(p.source, [])
    batches.get(p.source).push(p)
  }
  const transform = new Matrix4()
  for (const [source, batch] of batches) {
    const plant = plants[source]
    const prototype = meshPlant(plant, true, true)
    for (const part of prototype.children) {
      const mesh = new InstancedMesh(part.geometry, part.material, batch.length)
      mesh.name = part.name
      for (const [i, p] of batch.entries())
        mesh.setMatrixAt(i, transform.makeRotationY(p.turn).setPosition(p.x, 0, p.z))
      group.add(mesh)
    }
  }
}
