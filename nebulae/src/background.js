import { cloud, add } from '../../atlas/field.js'
// An independent emitting sheet in the camera frame, three times the width
// of the foreground study. Projection is cached during foreground rotation.
export function background(seed) {
  const b = cloud(seed + 316)
  const { rand, normal, put, scatter } = b
  for (let i = 0; i < 520; i++) {
    const phase = rand() * 6.283,
      arm = i % 5
    const x = rand() * 1.9 - 0.95
    const y = (arm - 2) * 0.21 + 0.18 * Math.sin(4 * x + arm) + 0.17 * x
    const width = 0.028 + 0.135 * rand() ** 2
    const tint = arm % 2 ? [0.46, 0.52, 1] : [1, 0.39, 0.18]
    put(
      add([x, y, 0], scatter(0.125)),
      width,
      0.0021 * (0.2 + rand() ** 2),
      tint,
      [1, 0.72 * Math.cos(4 * x + arm) + 0.17, 0.1 * Math.cos(phase)],
      1.5 + rand() * 2.5,
    )
  }
  for (let i = 0; i < 360; i++)
    put(
      [rand() * 2 - 1, rand() * 2 - 1, 0],
      0.001 + rand() ** 4 * 0.002,
      0.000005 + rand() ** 6 * 0.000045,
      [1, 0.9, 0.76],
      [1, 0, 0],
      1,
      1,
    )
  return b.finish()
}
