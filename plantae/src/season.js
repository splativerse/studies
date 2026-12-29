import { Color } from 'three'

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
export function applyCondition(plant, rng) {
  const { axes, leaves, organs, env, parameters: p } = plant
  const { rest, loss, transition, autumn } = env.season
  const damage = p.dieback / 100
  const standing = [],
    index = [],
    dead = [],
    shed = { axes: [], leaves: [] }
  let attached = 0
  for (const [i, axis] of axes.entries()) {
    const { parent, node, order } = axis
    const level = parent < 0 ? 1 : node / (axes[parent].pts.length - 1)
    // Lower scaffold branches tend to die first. A dead parent takes its
    // entire subtree with it. Fine twigs release before the heavier limbs.
    const threshold = order === 1 ? 0.68 * level + 0.32 * rng() : 0.55 + 0.45 * rng()
    const release = rng() ** (1 / Math.max(1, order))
    dead[i] = damage === 1 || !!dead[parent] || (order > 0 && damage > threshold)
    axis.dead = dead[i]
    if (parent >= 0 && (index[parent] === -1 || (order > 0 && dead[i] && release >= p.retention / 100))) {
      index.push(-1)
      shed.axes.push(axis)
      continue
    }
    index.push(standing.length)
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
    if (dead[l.parent] || rank < loss || (axes[l.parent].order === 0 && rank < damage)) {
      shed.leaves.push(l)
      continue
    }
    l.parent = index[l.parent]
    const tint = transition * (p.deciduous / 100)
    if (tint > 0) l.color.lerp(autumn ? fall : spring, tint * (0.47 + 0.5 * rank))
    if (rest > 0) l.color.multiplyScalar(1 - 0.32 * rest)
    kept.push(l)
  }
  plant.organs = organs
    .filter((o) => !dead[o.parent] && rest < 0.85)
    .map((o) => ({ ...o, parent: index[o.parent] }))
  plant.axes = standing
  plant.leaves = kept
  plant.shed = shed
  const state =
    damage === 1
      ? 'Standing dead'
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
  plant.condition = { state, attached, dropped: shed.axes.length, leafFall: shed.leaves.length }
  return plant
}
