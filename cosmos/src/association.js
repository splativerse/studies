// A small hierarchy in scene coordinates. Keep the member catalogue independent
// of display budget, then divide each member's light among its own samples.
import { add, cloud, cross, norm, scale, stride, tau, unit } from '../../atlas/field.js'
import { blend } from '../../atlas/paint.js'
import { controls, size } from './bezier.js'
import { groupRows } from './coarsen.js'

export function members(p) {
  const cluster = p.id === 'cluster'
  const { rand, ball } = cloud(p.seed)
  const count = Math.round((cluster ? 320 : 34) * p.structure)
  const centers = [[0, 0, 0]]
  const hosts = cluster ? 5 : 3
  for (let i = 1; i < hosts; i++) {
    let pos
    for (let attempt = 0; attempt < 24; attempt++) {
      pos = scale(ball(), 0.32 + rand() * 0.4)
      if (centers.every((q) => norm(add(q, pos, -1)) > 0.43)) break
    }
    centers.push(pos)
  }
  return Array.from({ length: count }, (_, i) => {
    const primary = i < hosts
    const host = primary ? i : rand() < (cluster ? 0.73 : 0.34) ? 0 : 1 + Math.floor(rand() * (hosts - 1))
    const extent = cluster ? (host ? 0.19 : 0.72) : 0.33
    const center = primary ? centers[i] : add(centers[host], ball(), extent * rand() ** 0.79 * p.spread)
    const strength = primary
      ? i === 0
        ? 1
        : 0.38 + 0.46 * rand()
      : (0.012 + 0.988 * rand() ** 4) * (cluster ? 0.23 : 0.12)
    const disk = cluster ? i !== 0 && rand() < 0.13 + 0.53 * norm(center) : i === 1 || rand() < 0.64
    const pole = ball(),
      u = unit(cross(pole, ball())),
      v = cross(pole, u)
    const radius = (cluster ? 0.029 : 0.057) * Math.sqrt(strength) * (0.78 + 0.46 * rand())
    const flux = (cluster ? 0.0036 : 0.0075) * strength ** 1.28
    return {
      center,
      u,
      v,
      pole,
      disk,
      radius,
      flux,
      phase: tau * rand(),
      tint: rand(),
      seed: Math.floor(rand() * 2 ** 32),
    }
  })
}
const warm = [1, 0.72, 0.43],
  old = [1, 0.88, 0.72],
  young = [0.28, 0.57, 1]

// Below one sample per galaxy, merge the unresolved cores into their nearest
// bright neighbours. Keep the light and spatial moments of every member.
function mergeCores(rows, list, count) {
  const bright = list
    .slice()
    .sort((a, b) => b.flux - a.flux)
    .slice(0, count)
  const cores = rows.subarray(0, list.length * stride)
  const merged = groupRows(cores, [{ start: 0, count: list.length }], (i) => {
    const [x, y, z] = list[i].center
    let nearest,
      best = Infinity
    for (const galaxy of bright) {
      if (galaxy === list[i]) return galaxy
      const [a, b, c] = galaxy.center
      const d = (x - a) ** 2 + (y - b) ** 2 + (z - c) ** 2
      if (d < best) {
        best = d
        nearest = galaxy
      }
    }
    return nearest
  })
  const result = rows.slice((list.length - count) * stride)
  result.set(merged.rows)
  return result
}

export function association(p) {
  const cluster = p.id === 'cluster',
    N = p.count,
    detail = p.detail ?? 0.28
  const list = members(p)
  const field = cloud(p.seed ^ 0x75f371)
  const sweeps = new Float32Array(N * size)
  let row = 0
  function emit(pos, sigma, weight, color, axis, aspect = 1, bow = null) {
    field.put(pos, sigma, weight, color, axis, aspect, 1)
    if (bow) {
      const half = Math.sqrt(5 * (aspect * aspect - 1)) * sigma * (p.reach ?? 1)
      sweeps[row * size] = sigma
      controls(pos, axis, bow, half, half * 0.21 * (p.bend ?? 1), 0, sweeps, row * size + 1)
    }
    row++
  }
  // Give every member a core even when the budget barely resolves the cluster.
  // Wide gas kernels already overlap heavily. Cap them to avoid excessive
  // overdraw and spend the remaining detail on resolving smaller galaxies.
  const stellar = N - Math.min(cluster ? 256 : 144, Math.round(N * 0.09))
  const budget = Math.max(0, stellar - list.length)
  const cost = list.map((g) => g.flux ** 0.74 * (g.disk ? 1.6 : 1))
  const total = cost.reduce((a, b) => a + b, 0)
  let sum = 0
  for (const [i, g] of list.entries()) {
    sum += cost[i]
    const count = 1 + i + Math.round((budget * sum) / total) - row
    const { center, u, v, pole, radius: r, flux, phase, tint } = g
    const { rand, normal } = cloud(g.seed)
    const color = blend(warm, old, tint)
    const disk = g.disk && count >= 8
    const bulge = disk ? 0.11 : 0.54
    const core = Math.max(1, Math.round(count * (disk ? 0.08 : 0.26)))
    for (let j = 0; j < core; j++) {
      const t = (j + 0.5) / core
      emit(
        center,
        r * (0.036 + 0.19 * t * t),
        (flux * (count === core ? 1 : bulge)) / core,
        color,
        u,
        1 + 0.54 * tint,
      )
    }
    const width = r * (0.048 + (0.52 - 0.25 * detail) / Math.sqrt(count))
    for (let j = core; j < count; j++) {
      const weight = (flux * (1 - bulge)) / (count - core)
      if (!disk) {
        // A concentrated old population surrounded by faint extended light.
        const t = (j - core + rand()) / (count - core)
        emit(center, r * (0.18 + 0.73 * t ** 3), weight, color, u, 1.18 + 0.82 * tint)
        continue
      }
      const arm = rand() < 0.25 + 0.22 * detail
      const t = arm ? 0.17 + 0.86 * rand() : -0.235 * Math.log((1 - rand()) * (1 - rand()))
      const pitch = 1.95 + 1.55 * tint
      const angle = arm ? phase + Math.PI * (j % 2) + pitch * Math.log(t) + 0.085 * normal() : tau * rand()
      const radial = add(scale(u, Math.cos(angle)), v, Math.sin(angle))
      const axis = unit(add(cross(pole, radial), radial, arm ? 1 / pitch : 0))
      const pos = add(add(center, radial, r * t), pole, r * normal() * (arm ? 0.018 : 0.043))
      const rgb = arm ? blend(young, old, rand() * 0.55) : blend(old, young, Math.min(0.55, t * 0.55))
      emit(
        pos,
        width * (arm ? 0.46 : 1.14),
        weight,
        rgb,
        axis,
        arm ? 2.45 : 1.65,
        arm ? scale(radial, -1) : null,
      )
    }
  }
  // Broad, faint gas. Its scale follows the association, independently of
  // the much smaller light profiles. Offset a portion toward infalling hosts.
  // At low budgets the one-core rows have no curves. Place the gas sweeps
  // after the merged stellar prefix in the final output.
  row = stellar
  const gas = N - stellar
  for (let i = 0; i < gas; i++) {
    const host = list[i % Math.min(5, list.length)]
    const local = i % 5 !== 0 && field.rand() < 0.34
    const pos = add(local ? host.center : list[0].center, field.scatter((local ? 0.095 : 0.32) * p.spread))
    const sigma = (0.05 + 0.075 * field.rand()) * p.spread
    const axis = unit(cross(pos, field.ball()))
    sweeps[row * size] = sigma
    controls(
      pos,
      axis,
      unit(pos),
      sigma * 2 * (p.reach ?? 1),
      -0.36 * sigma * (p.bend ?? 1),
      0,
      sweeps,
      row * size + 1,
    )
    field.put(pos, sigma, (cluster ? 0.047 : 0.009) / gas, [0.16, 0.32, 0.73], axis, 1.34)
    row++
  }
  const result = field.finish()
  if (stellar < list.length) result.rows = mergeCores(result.rows, list, stellar)
  return { ...result, sweeps }
}
