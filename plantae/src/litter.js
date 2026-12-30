import { Vector3 as V, Color, Quaternion } from 'three'
import { randomStream } from './grow.js'
import { clamp } from './model.js'

// Steady replacement stand. Input is dry volume proxy (m³ per model year).
// The living plants represent replacement growth, never debited twice.
export function litter(plant, years, decay = true, woodDecay = 1) {
  const { axes, leaves, env, parameters: p } = plant
  const pools = ['Blades', 'Sticks', 'Logs'].map((name) => ({
    name,
    input: 0,
    initial: 0,
    surface: 0,
    buried: 0,
    decayed: 0,
  }))
  const parts = [[], [], []]
  for (const [i, l] of [...leaves, ...plant.shed.leaves].entries()) {
    const count = l.juvenile ? 1 : plant.foliage?.branches * plant.foliage?.leaves || 1
    const volume = count * l.len * l.half * 1.35 * Math.min(0.001, l.len * 0.009)
    if (i < leaves.length) pools[0].input += volume * (0.9 - 0.62 * env.wood)
    else pools[0].initial += volume
    parts[0].push(l)
  }
  for (const [i, axis] of [...axes, ...plant.shed.axes].entries()) {
    if (i < axes.length && axis.dead && !axis.felled) continue
    const { pts, radii, order } = axis
    const kind = order ? 1 : 2
    let volume = 0
    for (let i = 1; i < pts.length; i++) {
      const a = radii[i - 1],
        b = radii[i]
      volume += (Math.PI / 3) * (a * a + a * b + b * b) * pts[i - 1].distanceTo(pts[i])
    }
    if (i < axes.length && !axis.felled)
      pools[kind].input += volume * (order ? 0.14 : 0.028) * (1.15 - env.wood * 0.55)
    else pools[kind].initial += volume
    parts[kind].push(axis)
  }
  const flooded = clamp((p.wetness - 60) / 23)
  const activity = decay
    ? env.warmth *
      (0.08 + 0.92 * env.water) *
      (1 - 0.96 * flooded) *
      (env.submerged + (1 - env.submerged) * clamp(p.oxygen / 21))
    : 0
  const burial = 0.003 + 0.11 * flooded
  pools.forEach((pool, i) => {
    pool.surface = pool.initial
    for (let year = 0; year < years; year++) {
      pool.surface += pool.input
      const loss = pool.surface * activity * [0.76, 0.27 * woodDecay, 0.065 * woodDecay][i]
      pool.decayed += loss
      pool.surface -= loss
      const deposit = pool.surface * burial
      pool.buried += deposit
      pool.surface -= deposit
    }
  })
  // A bounded visual sample of surface stock. Buried stock remains in the ledger.
  const fallen = { leaves: [], axes: [], env: { submerged: 0 }, seed: plant.seed, parameters: p }
  const rng = randomStream(plant.seed ^ 0xa0be)
  parts.forEach((items, i) => {
    const count = Math.round(
      Math.min(
        [100, 24, 3][i],
        (pools[i].surface / (pools[i].input + pools[i].initial * 0.12 || 1)) * [9, 2, 0.045][i],
      ),
    )
    for (let j = 0; j < count; j++) {
      const item = items[Math.floor(rng() * items.length)]
      const theta = rng() * Math.PI * 2
      const radius = Math.sqrt(rng()) * env.reach * (0.93 - 0.46 * env.habit)
      const pos = new V(Math.cos(theta) * radius, env.reach * 0.002, Math.sin(theta) * radius)
      const angle = rng() * Math.PI * 2
      const dir = new V(Math.cos(angle), 0, Math.sin(angle))
      const color = new Color(i ? 0x76533b : 0xa96924).multiplyScalar(0.6 + 0.6 * rng())
      if (!i) {
        fallen.leaves.push({
          ...item,
          origin: pos,
          dir,
          side: new V(-dir.z, 0, dir.x),
          color,
          bend: 0,
          twist: 0,
        })
      } else {
        const start = item.pts[0]
        const rotation = new Quaternion().setFromUnitVectors(
          item.pts.at(-1).clone().sub(start).normalize(),
          dir,
        )
        const pts = item.pts.map((v, k) => {
          const q = v.clone().sub(start).applyQuaternion(rotation).add(pos)
          q.y = item.radii[k]
          return q
        })
        fallen.axes.push({ ...item, pts, color, dead: false })
      }
    }
  })
  return { pools, fallen }
}
