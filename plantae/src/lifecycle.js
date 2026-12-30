import { Color, Quaternion, Vector3 as V } from 'three'

const unit = (x) => Math.min(1, Math.max(0, x))
function ramp(x, lo, hi) {
  const t = unit((x - lo) / (hi - lo))
  return t * t * (3 - 2 * t)
}
const up = new V(0, 1, 0)
const radial = (a) => new V(Math.cos(a), 0, Math.sin(a))

// Absolute age, never an elapsed-frame counter. Make the fate draw before
// inspecting any shoot, so it is stable across pruning and seasonal changes.
export function schedule({ parameters: p, env }, rand) {
  const durability = unit(0.92 * env.wood + 0.08 * env.bottle)
  const continuing = p.lifecycle === 'Continued growth'
  const age = p.age
  const fateDraw = rand(),
    crownDraw = rand(),
    angle = rand() * Math.PI * 2
  let fate = p.fate
  if (fate === 'Natural') {
    fate = fateDraw > durability ? 'Collapsed' : rand() < 0.48 ? 'Standing snag' : 'Seeded windfall'
  }
  let retention = p.retention / 100
  if (fate === 'Seeded windfall') {
    // The draw selects a break pattern. Some trunks strip completely.
    if (retention > 0 && retention < 1)
      retention = crownDraw < 0.18 ? 0 : crownDraw > 0.85 ? 1 : unit(retention + (crownDraw - 0.5) * 0.8)
    fate = retention === 0 ? 'Fallen trunk' : retention === 1 ? 'Fallen crown' : 'Partial crown'
  }
  if (fate === 'Fallen trunk') retention = 0
  if (fate === 'Fallen crown') retention = 1
  if (continuing) retention = p.retention / 100
  // Healthy branches never reappear. Fate changes the retention of newly
  // dead material, while prior damage uses the selected retention.
  const end = !continuing && fate !== 'Standing snag'
  const topple = end ? ramp(age, 95, 100) : 0
  const stage =
    age < 9
      ? 'Sprout'
      : age < 30
        ? 'Juvenile'
        : age < 48
          ? 'Establishing'
          : age < 57
            ? 'Mature'
            : continuing
              ? 'Continued growth'
              : age < 93
                ? 'Decline'
                : age <= 95 || !end
                  ? 'Standing snag'
                  : age < 100
                    ? 'Falling'
                    : fate
  const damageRate = (continuing ? 0.15 : 1) / 36
  const damage = Math.max(p.dieback / 100, unit((age - 57) * damageRate))
  const extent = (t) => (continuing ? 1 + 0.42 * unit((t - 50) / 50) : 1)
  const girth = (t) => (continuing ? 1 + (0.43 + 0.42 * durability) * unit((t - 50) / 50) : 1)
  return {
    age,
    stage,
    fate: continuing ? 'Ongoing' : fate,
    angle,
    topple,
    damage,
    damageRate,
    durability,
    retention,
    extent,
    girth,
  }
}

// A child starts from the current parent node, then grows along its own
// mature displacement. Delay higher orders and shoots farther up the stem.
export function develop(plant, life) {
  const { axes, leaves, organs, env } = plant
  const { age, extent, girth } = life
  if (age === 50) return
  if (age > 50) {
    if (extent(age) === 1) return
    for (const a of axes) {
      // Node zero is shared with the parent.
      for (let j = 1; j < a.pts.length; j++) a.pts[j].multiplyScalar(extent(age))
      if (a.parent < 0) a.pts[0].multiplyScalar(extent(age))
      a.radii = a.radii.map((r) => r * girth(age))
    }
    return
  }
  const growth = [],
    birth = []
  let primary = 0,
    leader = -1
  for (const [i, a] of axes.entries()) {
    const parent = axes[a.parent]
    const level = parent ? a.node / (parent.pts.length - 1) : 0
    if (a.kind) birth[i] = -10
    else if (!a.order) {
      if (leader < 0) leader = i
      birth[i] = primary++ === 0 ? -1.25 : 1 + Math.min(17, primary * 1.5)
    } else birth[i] = Math.max(birth[a.parent] + 3, 1 + a.order * 3 + level * 6)
    const t = unit((age - birth[i]) / (44 + 1.5 * a.order - birth[i]))
    growth[i] = t
    if (!t) continue
    const origin = parent ? parent.pts[a.node] : a.pts[0].clone().multiplyScalar(t)
    const base = a.pts[0]
    const length = t * (1.6 - 0.6 * t)
    a.pts = a.pts.map((v, j) => (j ? v.clone().sub(base).multiplyScalar(length).add(origin) : origin))
    a.radii = a.radii.map((r) => r * t ** 1.23)
  }
  const blades = []
  for (const l of leaves) {
    const t = ramp(growth[l.parent], 0.02 + (0.12 * l.node) / (axes[l.parent].pts.length - 1), 0.77) ** 0.56
    if (!t) continue
    l.origin = axes[l.parent].pts[l.node]
    l.len *= t
    l.half *= t ** 1.25
    blades.push(l)
  }
  // A temporary apical pair gives leafy plants a juvenile photosynthetic
  // surface before there are any adult terminal branches.
  if (leader >= 0 && age < 26 && leaves.length) {
    const stem = axes[leader],
      node = stem.pts.length - 1
    const len =
      Math.min(plant.foliage?.length ?? Infinity, env.reach * 0.12) *
      (0.28 + 0.72 * ramp(age, 0, 13)) *
      (1 - ramp(age, 12, 26))
    for (const sign of [-1, 1]) {
      const dir = new V(sign, 0.48, 0.1 * sign).normalize()
      blades.push({
        ...leaves[0],
        juvenile: true,
        origin: stem.pts[node],
        parent: leader,
        node,
        dir,
        side: new V().crossVectors(dir, up).normalize(),
        len,
        half: len * (0.11 + 0.22 * env.blade),
        bend: 0.16,
        twist: 0.12,
        color: leaves[0].color.clone(),
      })
    }
  }
  plant.leaves = blades
  plant.organs = organs.filter((o) => {
    const scale = ramp(age, 36, 50) * growth[o.parent]
    o.size *= scale
    o.origin = axes[o.parent].pts[o.node]
    return scale > 0
  })
  return growth
}

const amber = new Color(0xb4641e)
export function dropLeaf(l, at, life, reach, rank) {
  const t = unit((life.age - at) / (2.8 + 3.1 * rank))
  const a = rank * 437.73
  const drift = radial(a)
  const origin = l.origin.clone().multiplyScalar(life.extent(at) / life.extent(life.age))
  origin.addScaledVector(drift, reach * (0.05 + 0.32 * rank) * t)
  origin.y = origin.y * (1 - t * t) + reach * (0.0004 + 0.009 * rank) * t * t
  const dir = radial(17 * a)
  const rot = new Quaternion().setFromUnitVectors(l.dir, dir)
  const targetSide = new V(-dir.z, 0, dir.x)
  const side = l.side.clone().applyQuaternion(rot)
  const spin = Math.atan2(dir.dot(side.clone().cross(targetSide)), side.dot(targetSide))
  rot.premultiply(new Quaternion().setFromAxisAngle(dir, spin))
  const pose = new Quaternion().slerp(rot, t)
  return {
    ...l,
    origin,
    dir: l.dir.clone().applyQuaternion(pose),
    side: l.side.clone().applyQuaternion(pose),
    bend: l.bend * (1 - t),
    twist: l.twist * (1 - t),
    color: l.color
      .clone()
      .lerp(amber, 0.8)
      .multiplyScalar(0.35 + 0.85 * rank),
    parent: -1,
  }
}

// A released limb and its still-connected twigs travel as one rigid body.
// Compute the floor contact from the whole piece, not just the broken end.
export function dropWood(piece, life, reach) {
  const { axes, at, angle } = piece
  const t = unit((life.age - at) / 4)
  const ref = axes[0].pts
  const base = ref[0]
  const direction = ref.at(-1).clone().sub(base).normalize()
  const drift = radial(angle)
  const rotation = new Quaternion().slerp(new Quaternion().setFromUnitVectors(direction, drift), t)
  const scale = life.extent(at) / life.extent(life.age)
  const thick = life.girth(at) / life.girth(life.age)
  const pos = base
    .clone()
    .multiplyScalar(scale)
    .addScaledVector(drift, reach * 0.07 * t)
  let lowest = Infinity
  for (const a of axes) {
    a.pts = a.pts.map((v) => v.clone().sub(base).multiplyScalar(scale).applyQuaternion(rotation))
    a.radii = a.radii.map((r) => r * thick)
    a.pts.forEach((v, j) => (lowest = Math.min(lowest, v.y - a.radii[j])))
    a.color = new Color(0x775338)
  }
  pos.y = Math.max(-lowest, pos.y * (1 - t * t) - lowest * t * t)
  for (const a of axes) for (const v of a.pts) v.add(pos)
}

// Each primary pivots about its foot. Bend the parts of the crown that
// meet the floor, preserving each segment length and all fork connections.
export function windfall(axes, life) {
  const poses = []
  for (const [i, a] of axes.entries()) {
    if (a.kind) continue
    if (!a.order) {
      const heading = radial(life.angle + (life.fate === 'Collapsed' ? i * 2.4 : 0))
      heading.y = life.fate === 'Collapsed' ? 0.005 : 0.015 + 0.11 * life.retention
      const initial = a.pts.at(-1).clone().sub(a.pts[0]).normalize()
      const target = new Quaternion().setFromUnitVectors(initial, heading.normalize())
      poses[i] = { rotation: new Quaternion().slerp(target, life.topple), heading }
    } else poses[i] = poses[a.parent]
    const { rotation, heading } = poses[i]
    const original = a.pts
    const pts = [a.order ? axes[a.parent].pts[a.node] : original[0]]
    for (let j = 1; j < original.length; j++) {
      const step = original[j]
        .clone()
        .sub(original[j - 1])
        .applyQuaternion(rotation)
      const prev = pts[j - 1],
        length = step.length()
      const floor = a.radii[j] * life.topple
      if (prev.y + step.y < floor) {
        const rise = Math.min(length, floor - prev.y)
        step.y = 0
        if (!step.lengthSq()) step.copy(heading).setY(0)
        step.setLength(Math.sqrt(Math.max(0, length * length - rise * rise)))
        step.y = rise
      }
      pts.push(prev.clone().add(step))
    }
    a.pts = pts
    a.felled = true
  }
}
