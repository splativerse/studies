import { Color, Vector3 as V } from 'three'

function basis(dir) {
  return new V().crossVectors(dir, Math.abs(dir.y) > 0.91 ? new V(1, 0, 0) : new V(0, 1, 0)).normalize()
}

// Revolve a profile around a local axis. Used for spines, fruit and flower centers.
export function revolve(surface, origin, axis, profile, sides, color) {
  const side = basis(axis)
  let last
  for (const [height, width, light] of profile) {
    const c = origin.clone().addScaledVector(axis, height)
    const ring = []
    for (let i = 0; i < (width ? sides : 1); i++) {
      const radial = side.clone().applyAxisAngle(axis, (2 * Math.PI * i) / sides)
      ring.push(surface.vertex(c.clone().addScaledVector(radial, width), color, light))
    }
    if (last)
      for (let j = 0; j < sides; j++) {
        const k = (j + 1) % sides
        if (last.length === 1) surface.indices.push(last[0], ring[k], ring[j])
        else if (ring.length === 1) surface.indices.push(last[j], last[k], ring[0])
        else surface.indices.push(last[j], last[k], ring[j], ring[j], last[k], ring[k])
      }
    last = ring
  }
}
// A bare stalk lifts the head above its flag leaf. Narrow spikelets
// alternate along the upper axis and taper into fine awns.
function seedHead(surface, origin, dir, s, turn, preview) {
  const straw = new Color(0xcba151).lerp(new Color(0xffe6a0), 0.4 + 0.35 * Math.cos(turn))
  revolve(
    surface,
    origin,
    dir,
    [
      [0, 0.006 * s, 0.52],
      [0.52 * s, 0.005 * s, 0.86],
      [s, 0, 1.2],
    ],
    4,
    straw,
  )
  const count = preview ? 9 : 18
  for (let i = 0; i < count; i++) {
    const t = i / count
    const radial = basis(dir).applyAxisAngle(dir, turn + i * 2.75)
    const base = origin.clone().addScaledVector(dir, s * (0.48 + 0.5 * t))
    const axis = dir
      .clone()
      .addScaledVector(radial, 0.39 - 0.28 * t)
      .normalize()
    const length = s * (0.135 - 0.06 * t)
    const w = (preview ? 0.019 : 0.014) * s * (1 - 0.5 * t)
    const profile = [
      [0, 0, 0.58],
      [0.45 * length, w, 1.02],
    ]
    if (!preview) profile.push([length, w * 0.15, 1.28])
    profile.push([length * 1.65, 0, 1.44])
    revolve(surface, base, axis, profile, preview ? 3 : 4, straw)
  }
}

export function reproductive(surface, plant, preview) {
  const colors = [0xe34749, 0xffb51b, 0xfff1c8, 0xa352bf, 0xf45b90]
  const petal = new Color(colors[plant.seed % colors.length])
  const gold = new Color(0xf09a0c)
  for (const { type, origin, dir, size: s, turn, open = 1 } of plant.organs || []) {
    const sides = preview ? 6 : 12
    if (type === 'Seed heads') {
      seedHead(surface, origin, dir, s, turn, preview)
    } else if (type === 'Flowers') {
      const count = 5 + (plant.seed % 5)
      for (let i = 0; i < count; i++) {
        const out = basis(dir).applyAxisAngle(dir, turn + (i * 2 * Math.PI) / count)
        const across = out.clone().cross(dir)
        let prev
        const steps = preview ? 3 : 6
        for (let j = 0; j <= steps; j++) {
          const t = j / steps
          const c = origin
            .clone()
            .addScaledVector(out, t * s * (0.14 + 0.86 * open))
            .addScaledVector(dir, s * (0.19 * t + 0.3 * t * t + 0.65 * (1 - open) * t))
          const w = s * (0.04 + 0.44 * Math.sin(Math.PI * t ** 1.5) ** 0.55) * (0.4 + 0.6 * open)
          const line = [-1, 0, 1].map((u) =>
            surface.vertex(
              c
                .clone()
                .addScaledVector(across, u * w)
                .addScaledVector(dir, 0.29 * w * u * u),
              petal,
              0.39 + 0.96 * t,
            ),
          )
          if (prev)
            for (let k = 0; k < 2; k++)
              surface.indices.push(prev[k], prev[k + 1], line[k], line[k], prev[k + 1], line[k + 1])
          prev = line
        }
      }
      if (!preview)
        for (let i = 0; i < 7; i++) {
          const axis = basis(dir)
            .applyAxisAngle(dir, turn + (i * 2 * Math.PI) / 7)
            .multiplyScalar(0.27)
            .add(dir)
            .normalize()
          revolve(
            surface,
            origin,
            axis,
            [
              [0.2 * s, 0.024 * s, 0.8],
              [0.5 * s, 0.02 * s, 1],
              [0.51 * s, 0.046 * s, 1.2],
              [0.59 * s, 0, 1.5],
            ],
            5,
            gold,
          )
        }
      revolve(
        surface,
        origin,
        dir,
        [
          [0, 0, 0.5],
          [0.15 * s, 0.29 * s, 1],
          [0.3 * s, 0.21 * s, 1.4],
          [0.36 * s, 0, 1.6],
        ],
        sides,
        gold,
      )
    } else {
      const nut = type === 'Nuts'
      const down = new V(0, -1, 0)
      const stem = new V(dir.x, -0.48, dir.z).normalize()
      const end = origin.clone().addScaledVector(stem, 1.12 * s)
      revolve(
        surface,
        origin,
        stem,
        [
          [0, 0.039 * s, 0.8],
          [1.13 * s, 0.03 * s, 1],
        ],
        5,
        new Color(0x6e6325),
      )
      const profile = nut
        ? [
            [0, 0, 0.5],
            [0.28, 0.39, 0.8],
            [0.74, 0.33, 1],
            [1.01, 0, 0.5],
          ]
        : [
            [0, 0, 0.6],
            [0.1, 0.37, 0.94],
            [0.39, 0.51, 1.22],
            [0.68, 0.44, 0.8],
            [0.87, 0.28, 0.6],
            [0.96, 0, 0.45],
          ]
      revolve(
        surface,
        end,
        down,
        profile.map(([a, b, c]) => [a * s, b * s, c]),
        sides,
        new Color(nut ? 0xa4501b : 0xd32424),
      )
      if (nut)
        revolve(
          surface,
          end,
          down,
          [
            [-0.04 * s, 0, 0.6],
            [0.12 * s, 0.38 * s, 0.8],
            [0.32 * s, 0.43 * s, 1],
            [0.35 * s, 0.31 * s, 0.6],
          ],
          sides,
          new Color(0x65411f),
        )
    }
  }
}
