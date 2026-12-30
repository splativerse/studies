import { Color, DoubleSide, InstancedMesh, Matrix4, MeshStandardMaterial, Vector3 as V } from 'three'
import { randomStream } from './grow.js'

// Geometry is local to a terminal shoot, along +Y. Each instance is
// anchored at a real shoot node. The atlas drops folds, never enlarges leaves.
export function sprays(group, surface, plant, preview) {
  const f = plant.foliage
  const live = plant.leaves.filter((l) => !l.juvenile)
  if (!live.length) return
  const { length, width, twig, kind, branches, leaves } = f
  const rng = randomStream(plant.seed ^ 0xb7c31)
  const white = new Color(0xffffff)
  const stem = new Color(0xb19565)
  const y = new V(0, 1, 0),
    x = new V(1, 0, 0),
    zero = new V()
  const point = (p, c = white, b = 1) => surface.vertex(p, c, b)
  const at = (o, d, t) => o.clone().addScaledVector(d, t)
  const sideOf = (d) => new V().crossVectors(d, Math.abs(d.y) > 0.96 ? x : y).normalize()
  function ribbon(a, b, half, tip, c) {
    const s = sideOf(b.clone().sub(a).normalize())
    const i = point(at(a, s, -half), c, 0.66)
    point(at(a, s, half), c, 0.85)
    point(at(b, s, -tip), c, 0.76)
    point(at(b, s, tip), c, 1.05)
    surface.indices.push(i, i + 1, i + 2, i + 1, i + 3, i + 2)
  }
  function leaf(o, d) {
    const side = sideOf(d).applyAxisAngle(d, (rng() - 0.5) * 1.4)
    const len = length * (0.94 + 0.12 * rng()),
      half = len * width * 0.5
    const mid = at(o, d, 0.43 * len),
      tip = at(o, d, len)
    const shade = 0.76 + rng() * 0.48
    const i = point(o, white, 0.69 * shade)
    point(at(mid, side, half), white, shade)
    point(tip, white, 1.2 * shade)
    if (preview || kind === 'needle') {
      if (kind === 'needle') surface.indices.push(i, i + 1, i + 2)
      else {
        point(at(mid, side, -half), white, 0.88 * shade)
        surface.indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
      }
    } else {
      point(at(mid, side, -half), white, 0.88 * shade)
      point(at(mid, new V().crossVectors(d, side), 0.19 * half), white, 1.14 * shade)
      surface.indices.push(i, i + 1, i + 4, i + 4, i + 1, i + 2, i + 2, i + 3, i + 4, i + 4, i + 3, i)
    }
  }
  if (kind === 'fan') {
    const joint = at(zero, y, 0.49 * length)
    ribbon(zero, joint, 0.016 * length, 0.012 * length, stem)
    const n = preview ? 18 : 42
    for (let j = 0; j < n; j++) {
      const angle = ((j + 0.5 - n / 2) * 2.67) / n
      const dir = new V(Math.sin(angle), Math.cos(angle), 0)
      const across = new V(dir.y, -dir.x, 0)
      const tip = at(joint, dir, length * (0.88 + 0.12 * rng()))
      const mid = at(joint, dir, length * 0.61)
      tip.z = -0.12 * length
      const w = (length * 0.84) / n
      const i = point(joint)
      point(at(mid, across, -w), white, 0.75)
      point(at(mid, across, w), white, 1.16)
      point(tip, white, 0.96)
      surface.indices.push(i, i + 1, i + 2, i + 2, i + 1, i + 3)
    }
  } else {
    const needle = kind === 'needle'
    const dense = preview && live.length > 1500
    ribbon(zero, at(zero, y, twig), twig * 0.011, 0.002 * twig, needle ? white : stem)
    for (let j = 0; j < branches; j++) {
      const t = (j + 0.4) / branches
      const center = at(zero, y, t * twig)
      const a = j * 2.39996 + 0.39 * rng()
      const d = new V(Math.cos(a), 0.29 + 0.9 * t, Math.sin(a)).normalize()
      const arm = twig * (0.43 - 0.25 * t) * (0.8 + 0.4 * rng())
      const end = at(center, d, arm)
      // Paired green laterals represent a compact mass of finer branchlets.
      const thick = needle ? 0.031 * twig : 0.005 * twig
      ribbon(center, end, thick, thick * 0.21, needle ? white : stem)
      if (dense && needle) continue
      for (let k = 0; k < leaves; k += dense ? 2 : 1) {
        const fraction = (k + 1) / leaves
        const o = kind === 'palmate' ? end : at(center, d, arm * fraction)
        const out = sideOf(d).applyAxisAngle(d, k * 2.39996)
        const dir = out.addScaledVector(d, 0.22 + 0.74 * rng()).normalize()
        if (needle) {
          const small = at(o, dir, arm * 0.42)
          ribbon(o, small, 0.012 * twig, 0.001 * twig, white)
          leaf(small, dir)
        } else leaf(o, dir)
      }
    }
  }
  const geometry = surface.geometry()
  const mesh = new InstancedMesh(
    geometry,
    new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.8 }),
    live.length,
  )
  mesh.name = 'Blades'
  mesh.userData = { foliage: f.name, representativeLengthM: f.length, groupedNeedles: kind === 'needle' }
  const m = new Matrix4(),
    v = new V()
  for (const [i, l] of live.entries()) {
    v.crossVectors(l.side, l.dir).normalize()
    m.makeBasis(l.side, l.dir, v)
      .scale(new V().setScalar(l.len / length))
      .setPosition(l.origin)
    mesh.setMatrixAt(i, m)
    mesh.setColorAt(i, l.color)
  }
  group.add(mesh)
}
