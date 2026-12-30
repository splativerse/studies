import { Color, Vector3 as V } from 'three'
const golden = 2.39996323

// The crown is a single spiral of fronds. Older leaves attach just
// below the growing tip and bend down as they dry.
export function palmCrown(leaves, axis, index, p, env, profile, green, phase, rng) {
  const count = Math.round(18 + 25 * env.potentialEnergy + 5 * rng())
  const retained = Math.round(p.retention * 0.22 * Math.min(1, Math.max(0, (p.age - 15) / 33)))
  const last = axis.pts.length - 1
  for (let i = 0; i < count + retained; i++) {
    const dry = i >= count
    const age = i / count
    const turn = phase + golden * i + 0.18 * rng()
    const inclination = dry ? 2.62 + 0.21 * rng() : 0.12 + 2.13 * age ** 0.86 + 0.32 * (rng() - 0.5)
    const radial = new V(Math.cos(turn), 0, Math.sin(turn))
    const dir = radial.clone().multiplyScalar(Math.sin(inclination))
    dir.y = Math.cos(inclination)
    const side = new V(-radial.z, 0, radial.x).applyAxisAngle(dir, (rng() - 0.5) * 0.34)
    const length =
      Math.min(profile.length, 0.19 * env.reach) *
      (0.89 + 0.2 * rng()) *
      (dry ? 0.9 : Math.min(1, 0.58 + age * 2.6))
    const scale = dry ? 0.75 : 1
    const node = Math.max(
      1,
      last -
        Math.round(
          ((dry ? 0.43 + (0.66 * (i - count)) / retained : 0.42 * age) * last) / Math.max(env.reach, 2),
        ),
    )
    const color = dry ? new Color(0x97714a) : green.clone().lerp(new Color(0x50775e), 0.38)
    color.multiplyScalar(0.72 + 0.45 * rng())
    leaves.push({
      parent: index,
      node,
      origin: axis.pts[node],
      dir,
      side,
      len: length,
      half: length * 0.89 * scale,
      color,
      bend: 0.06 + 0.18 * age,
      twist: 0,
      fan: { age, dry, stalk: (1.05 + 0.26 * rng()) * scale, phase: turn },
    })
  }
}

// Sweep pleated rays from a common petiole. The inner sheet shares
// vertices up to each split. Separate, drooping tips extend past it.
export function fanMesh(surface, leaf, preview, fallen = false) {
  const { origin, dir, side, len, color, fan } = leaf
  const { age, dry, phase } = fan
  const normal = new V().crossVectors(side, dir).normalize()
  const stalk = len * fan.stalk
  const stalkColor = color.clone().lerp(new Color(0xb59c60), 0.48)
  const joint = origin.clone().addScaledVector(dir, stalk)
  const point = (p, c, b) => surface.vertex(p, c, b)
  let previous
  for (let j = 0; j < 3; j++) {
    const center = origin
      .clone()
      .lerp(joint, j / 2)
      .addScaledVector(normal, j === 1 && !fallen ? 0.06 * len : 0)
    const half = len * (j === 0 ? 0.086 : 0.024)
    const row = []
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2
      row.push(
        point(
          center
            .clone()
            .addScaledVector(side, half * Math.cos(a))
            .addScaledVector(normal, 0.018 * len * Math.sin(a)),
          stalkColor,
          0.81 + 0.17 * j,
        ),
      )
    }
    if (previous)
      for (let i = 0; i < 4; i++) {
        const k = (i + 1) % 4
        surface.indices.push(previous[i], previous[k], row[i], row[i], previous[k], row[k])
      }
    previous = row
  }
  const segments = preview ? 16 : 42
  const tipOpen = dry ? 0.44 : Math.min(1, 0.24 + age * 5)
  const drop = fallen ? 0 : dry ? 0.47 : 0.12 + 0.38 * age + 0.07 * Math.sin(phase)
  const start = point(joint, color, 0.52)
  let lo = Infinity,
    hi = -Infinity
  function ray(i, t, rib = false) {
    const u = (i / segments) * 2 - 1
    const a = u * 1.65
    const r = len * t * (1 - 0.06 * u * u)
    const cross = Math.sin(a) * r * tipOpen * (dry ? 1 - 0.47 * t : 1)
    lo = Math.min(lo, cross)
    hi = Math.max(hi, cross)
    const along = Math.cos(a) * r + (1 - tipOpen) * r * 0.64 + (dry ? 0.25 * r : 0)
    const pleat = (rib ? 0.042 : 0) * Math.sin(t * Math.PI)
    const fold = (0.15 * u * u * t + pleat - 0.095 * t * t) * len
    const pt = joint
      .clone()
      .addScaledVector(dir, along)
      .addScaledVector(side, cross)
      .addScaledVector(normal, fallen ? 0 : fold)
    pt.y -= len * drop * Math.max(0, (t - 0.44) / 0.56) ** 2 * (0.78 + 0.22 * Math.sin(i * 1.73 + phase))
    if (fallen) pt.y = Math.max(0, pt.y)
    return point(pt, color, (rib ? 1.12 : 0.78) * (0.66 + 0.47 * t))
  }
  const boundary = []
  for (let i = 0; i <= segments; i++)
    boundary.push(ray(i, 0.59 + 0.079 * Math.sin(i * 1.8 + phase) + 0.062 * Math.sin(0.6 * i + phase)))
  for (let i = 0; i < segments; i++) {
    const a = boundary[i],
      b = boundary[i + 1]
    const mid = ray(i + 0.5, 0.55, true)
    const l = ray(i + 0.11, 0.83),
      r = ray(i + 0.89, 0.83)
    const tip = ray(i + 0.5, 0.935 + 0.065 * Math.sin(i * 17 + phase), true)
    surface.indices.push(start, a, mid, start, mid, b, a, l, mid, mid, r, b, l, tip, mid, mid, tip, r)
  }
  return { span: hi - lo, petiole: stalk }
}
