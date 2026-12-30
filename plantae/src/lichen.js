import { Color, Vector3 as V } from 'three'
import { clamp } from './model.js'
import { revolve } from './organs.js'

export const hosts = ['Rock outcrop', 'Tree bark']
const tau = 2 * Math.PI
const normalAt = (bark, u) => (bark ? new V(Math.sin(u * 1.52), 0, Math.cos(u * 1.52)) : new V(0, 1, 0))

// Host and colony share the same chart. Displace the colony along the
// radial direction on bark and vertically on rock. Coordinates are local.
function chart(m) {
  const { bark, scale, phase, radius, fold } = m
  const h = (x, y) => {
    const n = Math.sin(127.1 * x + 311.7 * y + phase) * 43758.5453
    return n - Math.floor(n) - 0.5
  }
  function noise(x, y) {
    const i = Math.floor(x),
      j = Math.floor(y)
    let a = x - i,
      b = y - j
    a = a * a * (3 - 2 * a)
    b = b * b * (3 - 2 * b)
    return (1 - b) * ((1 - a) * h(i, j) + a * h(i + 1, j)) + b * ((1 - a) * h(i, j + 1) + a * h(i + 1, j + 1))
  }
  return (u, v) => {
    const theta = u * 1.52
    const nx = bark ? Math.sin(theta) : u,
      nz = bark ? Math.cos(theta) : v
    const coarse = noise(3 * nx + 2 * nz, 3 * v)
    const grit = noise(54 * nx, 48 * v + 19 * nz)
    let position, tone
    if (bark) {
      // Periodic grooves close at the back seam.
      const wave = theta * 19 + phase + 1.1 * coarse + 0.4 * Math.sin(7 * v + theta * 3)
      const groove = (0.5 + 0.5 * Math.cos(wave)) ** 4
      const grain = noise(nx * 34 + 10 * nz, 3.4 * v)
      const r = 0.68 + 0.052 * grain + 0.033 * coarse - 0.044 * groove + 0.012 * grit - 0.027 * v
      position = new V(r * nx, (1 + v) * 1.09, r * nz)
      tone = 0.88 + 0.69 * grain - 0.57 * groove + 0.43 * grit
    } else {
      // Cut the crown with intersecting fracture planes. The irregular
      // footprint, exposed face and thallus all use this same chart.
      const skew = 0.22 * Math.sin(phase)
      const along = u + skew * v
      const cross = v - 0.11 * u
      const slope = 0.21 * Math.cos(phase * 3)
      const face = Math.min(
        0.69 + slope * u - skew * v,
        1.38 - 1.08 * Math.abs(along + 0.28 * v),
        1.21 - 0.94 * Math.abs(cross - 0.35 * u),
        1.08 - 0.89 * Math.abs(0.61 * along + cross),
      )
      const joint = Math.abs(along - 0.48 * cross + 0.17 * coarse + 0.53 * Math.cos(phase))
      const split = Math.max(0, 1 - 15 * joint)
      const bed = Math.max(
        0.04,
        face + 0.28 * coarse + 0.082 * noise(8 * u, 11 * v) + 0.044 * grit - 0.08 * split,
      )
      const edge = 0.88 + 0.12 * coarse + 0.024 * grit
      position = new V(
        along * edge * (1 - 0.23 * v * v),
        bed,
        -cross * edge * (0.77 + 0.15 * Math.cos(phase) - 0.17 * u * u),
      )
      tone = 0.87 + 0.51 * coarse + 0.95 * grit + 0.16 * Math.sin(33 * bed + phase + 4 * u) - 0.38 * split
    }
    position.multiplyScalar(scale)
    const angle = Math.atan2(v, u)
    const lobes = Math.cos(13 * angle + phase + 1.8 * coarse) + 0.6 * Math.sin(27 * angle + phase)
    const limit =
      radius * (0.84 + 0.075 * lobes + 0.14 * coarse + 0.108 * noise(u * 14, v * 14) + 0.048 * grit)
    const distance = limit - Math.hypot(u, v)
    const rim = clamp(1 - distance / (0.165 * radius))
    const ridge = 1 - Math.abs(Math.sin(22 * u + phase + 4 * noise(u * 6, v * 5)) * Math.sin(25 * v + phase))
    const thickness = 0.008 + 0.005 * grit + 0.013 * ridge + fold * rim * (0.028 + 0.015 * lobes)
    const normal = normalAt(bark, u)
    const top = position.clone().addScaledVector(normal, scale * thickness)
    const light = 0.62 + 0.28 * ridge + 0.19 * coarse + 0.51 * grit + 0.35 * rim
    return { position, top, normal, light, tone, distance }
  }
}

export function growMat(seed, p, env, stream) {
  let rng = stream(seed)
  const bark = p.extension === hosts[1]
  const maturity = clamp(p.age / 50)
  const continuing = p.lifecycle === 'Continued growth'
  const damage = Math.max(p.dieback / 100, clamp((p.age - 57) / (continuing ? 300 : 40)))
  const scale = p.stature
  const vigor = 0.58 + 0.42 * env.potentialEnergy
  const radius =
    0.08 +
    (0.25 + 0.74 * env.spread) *
      vigor *
      maturity *
      (1 - 0.22 * damage) *
      (continuing && p.age > 50 ? 1 + 0.002 * (p.age - 50) : 1)
  const base = new Color(0xcbc591).lerp(new Color(0x73a77b), env.water)
  if (p.pigment !== 'Chlorophyll')
    base.set({ Amber: 0xe7a440, Plum: 0x976470, Obsidian: 0x544e48 }[p.pigment])
  base.lerp(new Color(0x796752), damage)
  const mat = { bark, scale, radius, phase: tau * rng(), fold: env.habit, base, discs: [] }
  const sample = chart(mat)
  const axes = []
  const forks = p.forks / 100
  function split(start, dir, length, r, depth, parent) {
    const order = depth
    const index = axes.length
    const end = start.clone().addScaledVector(dir, length)
    const mid = start
      .clone()
      .lerp(end, 0.47)
      .addScaledVector(new V(rng() - 0.5, rng() - 0.5, rng() - 0.5), 0.31 * length)
    axes.push({
      parent,
      node: parent < 0 ? 0 : 2,
      order,
      pts: [start, mid, end],
      radii: [r, 0.78 * r, 0.56 * r],
      color: base.clone().multiplyScalar(0.79 + 0.16 * depth),
      dead: damage === 1,
    })
    if (depth >= 1 + Math.floor(2.6 * forks) || rng() > forks + 0.2) return
    const side = new V()
      .crossVectors(dir, Math.abs(dir.y) < 0.91 ? new V(0, 1, 0) : new V(1, 0, 0))
      .normalize()
    side.applyAxisAngle(dir, tau * rng())
    for (const sign of [-1, 1]) {
      const next = dir
        .clone()
        .addScaledVector(side, sign * (0.32 + 0.66 * rng()))
        .normalize()
      split(end, next, length * (0.54 + 0.33 * rng()), r * 0.64, depth + 1, index)
    }
  }
  // Select grid vertices shared by both mesh resolutions. Every shoot
  // starts exactly on the continuous upper sheet, including on curved bark.
  for (let j = -19; j <= 19; j++)
    for (let i = -19; i <= 19; i++) {
      const u = i / 20,
        v = j / 20
      const point = sample(u, v)
      rng = stream(seed ^ Math.imul(43 * j + i + 1973, 0x9417))
      const pick = rng(),
        disc = rng()
      if (point.distance < 0.018) continue
      if (disc < 0.084 * maturity * (1 - damage))
        mat.discs.push({ center: point.top, normal: point.normal, radius: scale * (0.01 + 0.019 * pick) })
      if (pick >= forks * (0.05 + env.habit * 0.23) * maturity * (1 - damage)) continue
      const dir = point.normal
        .clone()
        .addScaledVector(new V(rng() - 0.5, rng() - 0.5, rng() - 0.5), 0.98)
        .normalize()
      const length =
        Math.min(1.35, env.gravity ** (-1 / 3)) *
        scale *
        env.habit *
        (0.13 + 0.22 * rng()) *
        clamp(point.distance / 0.2) *
        maturity
      if (length > scale * 0.004) split(point.top, dir, length, scale * (0.006 + 0.009 * env.habit), 0, -1)
    }
  const stage =
    damage === 1 ? 'Dry remnant' : damage > 0 ? 'Decline' : maturity < 1 ? 'Spreading' : 'Established'
  env.energy *= 1 - damage
  return {
    seed,
    parameters: p,
    env,
    mat,
    axes,
    leaves: [],
    organs: [],
    shed: { axes: [], leaves: [] },
    crown: { radius: scale * radius, height: scale * 0.62 * env.habit, fullCount: 0 },
    condition: { state: stage, attached: 0, dropped: 0, leafFall: 0 },
    life: {
      age: p.age,
      stage,
      ageFactor: 1 - damage,
      topple: false,
      leaves: 0,
      sticks: 0,
      branches: 0,
      fallen: false,
    },
  }
}

export function matSurface(plant, host, sheet, cups, preview) {
  const m = plant.mat
  const sample = chart(m)
  const n = preview ? 20 : 60
  const w = m.bark ? Math.ceil((Math.PI * n) / 1.52) : n
  const substrate = new Color(m.bark ? 0x845938 : 0x77716b)
  const edge = new Map()
  const rimColor = m.base.clone().lerp(new Color(0xecde9b), 0.3)
  function vertex(p) {
    if (p.node === undefined) p.node = sheet.vertex(p.top, m.base, p.light)
    return p.node
  }
  function crossing(a, b) {
    const key = Math.min(a.index, b.index) * 100000 + Math.max(a.index, b.index)
    if (!edge.has(key)) {
      const t = a.distance / (a.distance - b.distance)
      edge.set(key, sheet.vertex(a.top.clone().lerp(b.top, t), rimColor, 1.07))
    }
    return edge.get(key)
  }
  function face(a, b, c) {
    host.indices.push(a.index, b.index, c.index)
    if (a.distance < 0 && b.distance < 0 && c.distance < 0) return
    const points = [a, b, c],
      polygon = []
    for (let j = 0; j < 3; j++) {
      const p = points[j],
        q = points[(j + 1) % 3]
      if (p.distance >= 0) polygon.push(vertex(p))
      if (p.distance >= 0 !== q.distance >= 0) polygon.push(crossing(p, q))
    }
    sheet.indices.push(...polygon.slice(0, 3))
    if (polygon.length === 4) sheet.indices.push(polygon[0], polygon[2], polygon[3])
  }
  let previous
  const border = []
  for (let j = -n; j <= n; j++) {
    const row = []
    for (let i = -w; i <= w; i++) {
      const u = m.bark && Math.abs(i) === w ? (Math.sign(i) * Math.PI) / 1.52 : i / n
      const p = sample(u, j / n)
      p.index = host.vertex(p.position, substrate, Math.max(0.08, p.tone))
      if (i > -w && previous) {
        const k = i + w
        face(previous[k - 1], previous[k], p)
        face(previous[k - 1], p, row[k - 1])
      }
      if (!m.bark) {
        if (j === -n) border[i + n] = p
        else if (i === n) border[3 * n + j] = p
        else if (j === n) border[5 * n - i] = p
        else if (i === -n) border[7 * n - j] = p
      }
      row.push(p)
    }
    if (m.bark && Math.abs(j) === n) {
      const center = host.vertex(new V(0, row[0].position.y, 0), new Color(0xbc9463), 0.8)
      for (let k = 1; k < row.length; k++) host.indices.push(center, row[k - 1].index, row[k].index)
    }
    previous = row
  }
  if (!m.bark) {
    const bottom = host.vertex(new V(), substrate, 0.4)
    const foot = border.map((p) =>
      host.vertex(new V(0.97 * p.position.x, 0, 0.97 * p.position.z), substrate, 0.45),
    )
    for (let k = 0; k < border.length; k++) {
      const next = (k + 1) % border.length
      host.indices.push(
        border[next].index,
        border[k].index,
        foot[k],
        foot[k],
        foot[next],
        border[next].index,
        foot[k],
        bottom,
        foot[next],
      )
    }
  }
  for (const { center, normal, radius: r } of m.discs) {
    revolve(
      cups,
      center,
      normal,
      [
        [0, r * 0.65, 0.72],
        [r * 0.49, r, 1.05],
        [r * 0.62, r * 0.87, 1.3],
        [r * 0.36, 0, 0.38],
      ],
      preview ? 6 : 12,
      new Color(0xd78034),
    )
  }
  host.finish()
  sheet.finish()
  cups.finish()
}
