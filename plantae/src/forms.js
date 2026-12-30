import { Color, Vector3 as V } from 'three'

const golden = 2.39996323
const up = new V(0, 1, 0)
const radial = (a) => new V(Math.cos(a), 0, Math.sin(a))
export const specialForms = ['Basal rosette', 'Pinnate fern', 'Cushion', 'Kelp']

// Use the same node graph as branching plants so growth, shedding and
// export operate on real stipes, frond axes and individual leaf blades.
export function growForm(p, env, axes, leaves, green, rand, phase) {
  const { reach, earthReach, spread, habit, blade, potentialEnergy: energy, submerged } = env
  function stem(pts, r, parent = -1, node = 0, kind) {
    const axis = {
      parent,
      node,
      order: 0,
      pts,
      radii: pts.map((_, i) => earthReach * r * (1 - (0.73 * i) / (pts.length - 1))),
      color: green.clone().multiplyScalar(0.65),
    }
    if (kind) axis.kind = kind
    return axes.push(axis) - 1
  }
  function leaf(parent, node, dir, len, half, bend) {
    if (!blade) return
    dir.normalize()
    leaves.push({
      parent,
      node,
      origin: axes[parent].pts[node],
      dir,
      side: new V().crossVectors(dir, up).normalize(),
      len,
      half,
      bend,
      twist: (rand() - 0.5) * 0.8,
      color: green.clone().multiplyScalar(0.56 + rand() * 0.68),
      form: p.extension,
    })
  }
  if (p.extension === 'Basal rosette') {
    if (p.pigment === 'Chlorophyll') green.lerp(new Color(0x50866e), 0.78)
    const base = stem(
      Array.from({ length: 7 }, (_, i) => new V(0, 0.018 * i * reach, 0)),
      0.062,
    )
    const count = Math.round(22 + 20 * energy)
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1),
        a = phase + i * golden
      const tilt = (1 - t) * (0.64 + spread * 0.96) + 0.05 + 0.065 * rand()
      const len = reach * (0.97 - 0.35 * t) * (0.9 + 0.2 * rand())
      leaf(
        base,
        1 + Math.round(5 * t),
        radial(a).multiplyScalar(Math.sin(tilt)).setY(Math.cos(tilt)),
        len,
        len * (0.04 + 0.103 * blade),
        0.13 * (1 - t),
      )
    }
  } else if (p.extension === 'Pinnate fern') {
    const count = Math.round(7 + 8 * energy)
    const base = Array.from({ length: count }, (_, i) =>
      new V((i / count - 0.5) * 0.12, -0.025, 0.025 * Math.sin(i)).multiplyScalar(reach),
    )
    stem(base, 0.018, -1, 0, 'Rhizome')
    for (let i = 0; i < count; i++) {
      const out = radial(i * golden + phase),
        side = out.clone().cross(up)
      const pts = [base[i]],
        length = reach * (0.69 + 0.4 * rand())
      const lean = (spread * i) / count
      for (let j = 1; j <= 19; j++) {
        const angle = 0.08 + 0.87 * lean + ((0.62 + 1.35 * lean) * j) / 19
        pts.push(
          pts[j - 1]
            .clone()
            .addScaledVector(out, (Math.sin(angle) * length) / 19)
            .addScaledVector(up, (Math.cos(angle) * length) / 19),
        )
      }
      const parent = stem(pts, 0.005, 0, i)
      for (let j = 5; j <= 19; j++) {
        const t = (j - 5) / 14
        const len = length * (0.035 + 0.14 * (1 - t ** 2) * (0.84 + 0.2 * Math.sin(5 * t)))
        const tangent = pts[j]
          .clone()
          .sub(pts[j - 1])
          .normalize()
        for (const sign of [-1, 1]) {
          const dir = side
            .clone()
            .multiplyScalar(sign)
            .addScaledVector(tangent, 0.32 + t * 0.5)
            .addScaledVector(up, 0.08 * rand())
          leaf(parent, j, dir, len, len * (0.055 + 0.17 * blade), 0.14)
        }
      }
    }
  } else if (p.extension === 'Cushion') {
    const count = Math.round(66 + 70 * energy)
    for (let i = 0; i < count; i++) {
      const t = Math.sqrt(i / count),
        out = radial(i * golden + phase)
      const tip = out
        .multiplyScalar((0.8 + 1.12 * spread) * t)
        .setY(0.83 * Math.sqrt(1 - 0.94 * t * t) + 0.1 * rand())
        .multiplyScalar(reach)
      const parent = stem(
        [
          new V(),
          tip
            .clone()
            .multiplyScalar(0.7)
            .setY(tip.y * 0.35),
          tip,
        ],
        0.021,
      )
      for (let j = 0; j < 12; j++) {
        const dir = radial(phase + j * golden + i).setY(0.15 + j * 0.17)
        const len = reach * (0.18 + 0.14 * rand())
        leaf(parent, j < 3 ? 1 : 2, dir, len, len * (0.09 + 0.25 * blade), 0.1)
      }
    }
  } else if (p.extension === 'Kelp') {
    // A shared current bends the whole stand. Each stipe has its own phase.
    const count = Math.round(4 + 7 * (1 - habit))
    if (p.pigment === 'Amber') green.lerp(new Color(0x655914), 0.72)
    for (let i = 0; i < count; i++) {
      const a = phase + i * golden,
        out = radial(a),
        length = reach * (i ? 0.58 + 0.45 * rand() : 1)
      const pts = [new V()]
      for (let j = 1; j <= 34; j++) {
        const t = j / 34
        const point = out
          .clone()
          .multiplyScalar(0.32 * spread * Math.sin(t * 2))
          .setY(t)
        point.x += submerged * (0.24 * t * t + 0.035 * t * Math.sin(t * 8 + a))
        pts.push(point.multiplyScalar(length))
      }
      const parent = stem(pts, Math.min(0.004, 0.017 / earthReach))
      for (let j = 4; j <= 34; j++) {
        const dir = radial(a + j * 2.9).setY(0.12 + 0.65 * rand())
        dir.x += submerged * 0.83
        const len = Math.min(1.05, reach * 0.16) * (0.6 + 0.49 * rand()) * (1 - 0.35 * (j / 34) ** 4)
        leaf(parent, j, dir, len, len * (0.034 + 0.089 * blade), 0.17 - 0.34 * submerged)
      }
      const foot = out.multiplyScalar(Math.min(0.3, 0.065 * reach))
      const grip = stem(
        [
          pts[0],
          foot
            .clone()
            .multiplyScalar(0.46)
            .setY(foot.length() * 0.18),
          foot,
        ],
        Math.min(0.006, 0.027 / earthReach),
        parent,
      )
      axes[grip].order = 1
    }
  }
}
