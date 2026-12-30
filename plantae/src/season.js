import { Color } from 'three'
import { schedule, develop, dropWood, dropLeaf, windfall } from './lifecycle.js'

const unit = (x) => Math.max(0, Math.min(1, x))
const rad = Math.PI / 180

// Circular orbit, zero longitude at the northward equinox. The light geometry
// is separate from the illustrative, instantaneous temperature and bud cues.
export function season(p) {
  const lat = p.latitude * rad,
    phase = p.orbit * rad
  const sinTilt = Math.sin(p.tilt * rad)
  const decl = Math.asin(sinTilt * Math.sin(phase))
  const a = Math.sin(lat) * Math.sin(decl),
    b = Math.cos(lat) * Math.cos(decl)
  const daylight =
    b < 1e-12
      ? Math.abs(a) < 1e-12
        ? 12
        : a > 0
          ? 24
          : 0
      : (24 / Math.PI) * Math.acos(Math.max(-1, Math.min(1, -a / b)))
  const amplitude = Math.abs(Math.sin(lat)) * sinTilt
  const temp = p.temp - 32 * (amplitude - a)
  const rest = Math.max(unit((11.75 - daylight) / 3), unit((9 - temp) / 8))
  const autumn = Math.cos(phase) * Math.sin(lat) < 0
  const transition = unit(amplitude * 4) * unit(1 - Math.abs(daylight - 12) / 3.5)
  const loss = (p.deciduous / 100) * Math.max(rest, transition * (autumn ? 0.29 : 0.52))
  const activity = (1 - rest) * (1 - p.dieback / 100)
  return { daylight, temp, rest, activity, loss, autumn, transition }
}

// Work on the completed shoot graph so neither dormancy nor death can
// change the positions of surviving branches. Every decision uses a stable
// draw, including decisions on descendants whose parent has already fallen.
export function applyCondition(plant, rng, fateRng) {
  const life = schedule(plant, fateRng)
  const growth = develop(plant, life)
  const { axes, leaves, organs, env, parameters: p } = plant
  // Record the potential crown before any material moves to the floor.
  let radius = 0,
    height = 0
  for (const [i, a] of axes.entries())
    if (!growth || growth[i])
      for (const v of a.pts) {
        radius = Math.max(radius, Math.hypot(v.x, v.z))
        height = Math.max(height, v.y)
      }
  for (const l of leaves) {
    const reach =
      l.len +
      (l.juvenile
        ? 0
        : l.fan
          ? l.len * l.fan.stalk
          : ((plant.foliage?.twig ?? 0) * l.len) / (plant.foliage?.length ?? 1))
    radius = Math.max(radius, Math.hypot(l.origin.x + l.dir.x * reach, l.origin.z + l.dir.z * reach))
    height = Math.max(height, l.origin.y + reach * (l.dir.y - l.bend))
  }
  radius = Math.max(0.05 * env.reach, radius * 0.76)
  plant.crown = { radius, height, fullCount: leaves.length }
  const { rest, loss, transition, autumn } = env.season
  const { age, damage, damageRate } = life
  const standing = [],
    index = [],
    death = [],
    pieces = [],
    owner = [],
    detached = []
  const shed = { axes: [], leaves: [] }
  let attached = 0
  // Age zero is already past the fall of material lost to the selected
  // season or pre-existing injury. Later events carry absolute release ages.
  const onset = (threshold) =>
    p.dieback / 100 > threshold || p.dieback === 100 ? -10 : 57 + threshold / damageRate
  for (const [i, axis] of axes.entries()) {
    const { parent, node, order } = axis
    const level = parent < 0 ? 1 : node / (axes[parent].pts.length - 1)
    const threshold = order === 1 ? 0.68 * level + 0.32 * rng() : 0.55 + 0.45 * rng()
    const release = rng() ** (1 / Math.max(1, order))
    if (growth && !growth[i]) continue
    death[i] = Math.min(death[parent] ?? Infinity, onset(order ? threshold : 1))
    // Old shaded lower whorls can die while the leader is still healthy.
    // Descendants inherit the event and use the usual snag/drop controls.
    if (plant.foliage?.name === 'Pine' && order === 1 && level < 0.26)
      death[i] = Math.min(death[i], 24 + 75 * level)
    axis.dead = age >= death[i]
    const inherited = owner[parent]
    const retention = death[i] < 0 ? p.retention / 100 : life.retention
    let at = order && release >= retention ? death[i] : Infinity
    // A stripped windfall may also break off previously retained wood.
    if (order && life.fate === 'Fallen trunk') at = Math.min(at, 93)
    if (inherited && inherited.at <= at) owner[i] = inherited
    else if (age >= at) {
      owner[i] = { at, angle: life.angle + 2.39996 * i, axes: [], kind: order === 1 ? 'branch' : 'stick' }
      pieces.push(owner[i])
    }
    if (owner[i]) {
      axis.parent = owner[i] === inherited ? detached[parent] : -1
      detached[i] = shed.axes.length
      owner[i].axes.push(axis)
      shed.axes.push(axis)
      continue
    }
    index[i] = standing.length
    axis.parent = parent < 0 ? -1 : index[parent]
    if (axis.dead) {
      axis.color = new Color(order ? 0x88745e : 0x776859)
      if (order) attached++
    }
    standing.push(axis)
  }
  const kept = []
  const fall = new Color(0xd55d13),
    spring = new Color(0x9fbb3f)
  for (const l of leaves) {
    const rank = rng()
    const early = rank < loss || (!axes[l.parent].order && rank < p.dieback / 100)
    const release = early ? -10 : Math.min(death[l.parent], 57 + (rank * 0.94) / damageRate)
    if (age >= release) {
      shed.leaves.push(dropLeaf(l, release, life, env.reach, rank))
      continue
    }
    l.parent = index[l.parent]
    const tint = transition * (p.deciduous / 100)
    if (tint > 0) l.color.lerp(autumn ? fall : spring, tint * (0.47 + 0.5 * rank))
    if (rest > 0) l.color.multiplyScalar(1 - 0.32 * rest)
    if (age > 50) l.color.lerp(fall, 0.82 * unit((age - release + 7) / 7))
    kept.push(l)
  }
  plant.organs = organs
    .filter((o) => age < death[o.parent] && rest < 0.85)
    .map((o) => ({ ...o, parent: index[o.parent] }))
  for (const piece of pieces) dropWood(piece, life, env.reach)
  // Reconnect each detached piece inside its own parent-indexed graph.
  for (const a of shed.axes) if (a.parent >= 0) a.pts[0] = shed.axes[a.parent].pts[a.node]
  if (life.topple) windfall(standing, life)
  plant.axes = standing
  plant.leaves = kept
  plant.shed = shed
  const state =
    damage === 1
      ? life.topple
        ? life.stage
        : 'Standing dead'
      : rest === 1
        ? 'Dormant'
        : damage > 0
          ? 'Partial dieback'
          : transition > 0.4 && p.deciduous > 0
            ? autumn
              ? 'Senescing'
              : 'Leafing out'
            : rest > 0
              ? autumn
                ? 'Slowing'
                : 'Waking'
              : 'Active'
  env.season.activity = (1 - rest) * (1 - damage)
  const ageFactor = p.dieback === 100 ? 0 : (1 - damage) / (1 - p.dieback / 100)
  env.energy *= ageFactor
  plant.condition = { state, attached, dropped: shed.axes.length, leafFall: shed.leaves.length }
  const branches = pieces.filter((piece) => piece.kind === 'branch').length
  plant.life = {
    age,
    ageFactor,
    topple: life.topple,
    stage: life.stage,
    fate: life.fate,
    durability: life.durability,
    retention: life.retention,
    branches,
    sticks: pieces.length - branches,
    leaves: shed.leaves.length,
    fallen: life.topple === 1,
  }
  return plant
}
