// Composite volcanic landforms. The vent lookup still owns location, radius
// and nominal relief. Each edifice has its own tangent frame and history.
import { clamp, random } from '../../atlas/paint.js'

const bell = (x) => Math.exp(-x * x)
const smooth = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t))
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

function frame(up, heading) {
  const side = cross(up, Math.abs(up[1]) > 0.92 ? [1, 0, 0] : [0, 1, 0])
  const right = side.map((x) => x / Math.hypot(...side))
  const axis = cross(up, right).map((x, i) => x * Math.sin(heading) + right[i] * Math.cos(heading))
  const across = cross(up, axis)
  return [axis, across]
}

export function edifice(v, p, noise) {
  const rng = random(p.landSeed ^ Math.imul(p.featureSeed + 4, 0x915d371b) ^ Math.imul(v.id + 1, 0x5bb137))
  const roll = rng()
  const q = roll / (p.ventVariety * 0.01)
  const form =
    q < 0.17
      ? 'caldera'
      : q < 0.32
        ? 'breach'
        : q < 0.46
          ? 'resurgent'
          : q < 0.63
            ? 'twin'
            : q < 0.8
              ? 'fissure'
              : v.type
  const heading = rng() * Math.PI * 2
  const [axis, across] = frame(v.up, heading)
  const collapsed = ['caldera', 'breach', 'resurgent'].includes(form)
  const rim = collapsed ? 0.21 + 0.22 * rng() : v.rim * (0.55 + 0.5 * rng())
  const round = (form === 'cone' || form === 'shield') && roll > 0.934
  const distortion = round ? 0.06 : 1
  const oval = 1 + distortion * (0.36 * rng() - 0.26),
    offset = (rng() - 0.5) * 0.18
  const width = 0.68 + 0.26 * rng()
  const tilt = (rng() - 0.5) * 0.5
  const key = 61 * rng()
  const wear = v.wear ?? 0
  const coneHeight = form === 'shield' ? 0.8 : 1
  const lobes = []
  const count =
    form === 'fissure' ? 4 + Math.floor(rng() * 4) : form === 'twin' ? 1 : form === 'resurgent' ? 1 : 0
  for (let i = 0; i < count; i++) {
    const t = i / Math.max(1, count - 1)
    const l =
      form === 'fissure'
        ? [0.62 * (2 * t - 1), 0.21 * (rng() - 0.5), 0.17 + 0.16 * rng(), 0.29 + 0.35 * rng()]
        : form === 'resurgent'
          ? [rim * 0.28, rim * (rng() - 0.5) * 0.7, rim * (0.46 + 0.25 * rng()), 0.38 + 0.48 * rng()]
          : [0.28 + 0.19 * rng(), 0.21 * (rng() - 0.5), 0.29 + 0.23 * rng(), 0.54 + 0.44 * rng()]
    lobes.push(l)
  }
  const gullies = Array.from({ length: 2 + Math.floor(4 * rng()) }, () => {
    const a = rng() * 2 * Math.PI
    return [Math.cos(a), Math.sin(a), 0.022 + 0.035 * rng(), 0.06 + 0.31 * rng(), rng() - 0.5]
  })
  Object.assign(v, { form, round, heading, rim, lobes })
  return (delta, d) => {
    const x = dot(axis, delta),
      y = dot(across, delta)
    // Perturb the footprint in fixed horizontal units. Constant angular
    // frequencies leave conspicuous spokes from the rim to the foot.
    const n = (k, u = 0) => noise(k * x, k * y, key + u)
    const warpX = distortion * (0.115 * n(3) + 0.026 * n(11, 1) + 0.006 * n(34, 2))
    const warpY = distortion * (0.1 * n(3, 4) + 0.03 * n(10, 5) + 0.007 * n(29, 6))
    const u = x + warpX,
      vv = y + warpY
    const r = Math.hypot(u, vv / oval)
    const apron = smooth(1 - r / width) ** (form === 'shield' ? 1 : 1.6)
    let h
    if (collapsed) {
      const wall = Math.hypot(x + 0.48 * warpX - offset, y / oval + 0.5 * warpY) / rim
      const rise = smooth((wall - 0.71) / 0.31)
      const flank = smooth(1 - (Math.max(0, wall - 1) * rim) / (width - rim))
      h = (0.09 + 0.69 * rise) * flank ** 1.52 * (1 + tilt * x + 0.19 * n(6, 13))
      if (form === 'breach') {
        const opening = bell((y + 0.43 * warpY - 0.16 * x) / (0.09 + 0.43 * Math.max(0, x)))
        h *= 1 - 0.97 * opening * smooth((x + 0.13) / 0.26)
      }
    } else {
      const rr = Math.hypot(x + 0.56 * warpX, y / oval + 0.56 * warpY)
      const outer = clamp((width - rr) / (width - rim))
      const main = outer ** (form === 'shield' ? 1.6 : 2.7)
      const pit = 0.34 * smooth(1 - rr / rim)
      h = coneHeight * (0.29 * apron + 0.71 * main - pit)
      if (form === 'fissure') h = 0.31 * smooth(1 - Math.hypot(u * 0.94, vv * 2.7))
    }
    for (const [a, b, w, height] of lobes) {
      const t = Math.hypot(x + 0.28 * warpX - a, y + 0.35 * warpY - b) / w
      const other = height * (smooth(1 - t) ** 1.45 - 0.29 * bell(t / 0.13))
      h = Math.max(h, other) + 0.14 * Math.min(h, other)
    }
    // One flank may slump or carry a lobe of younger flows. Incise
    // wandering valleys in the exposed slopes at several physical scales.
    const flow =
      distortion *
      bell((y - 0.12 * n(4, 9) - tilt * x) / (0.09 + 0.12 * d)) *
      smooth(x / 0.35) *
      smooth((0.91 - x) / 0.45)
    let cut = 0.35 * bell(n(8, 20) * 5) + 0.19 * bell(n(19, 21) * 6) + 0.11 * bell(n(46, 22) * 6)
    for (const [c, s, w, start, turn] of gullies) {
      const t = x * c + y * s
      if (t <= start) continue
      const path = y * c - x * s + turn * t * t + 0.52 * warpY
      cut += 1.7 * bell(path / (w * (1 + t))) * smooth((t - start) / 0.15)
    }
    const surface = 0.06 * n(12, 7) + 0.024 * n(29, 11) + 0.011 * n(71, 12) + 0.004 * n(145, 15)
    const loss = wear * h * (0.11 + 0.19 * cut * (round ? 0.3 : 1) + 0.31 * flow)
    const looseM = wear * (0.06 * flow + 0.03 * apron * cut)
    const shape = h * (1 + surface * (round ? 0.5 : 1)) - loss + looseM + 0.08 * flow
    const scale = v.reliefM * smooth((1 - d) / 0.21)
    return { height: scale * Math.max(0, shape), looseM: scale * looseM }
  }
}

// Broad shields follow the surface arc. A broken scarp marks sectors of
// flank failure. The repose angle controls only loose material at the toe.
export function shieldApron(v, p, radiusM, noise) {
  const rng = random(p.landSeed ^ Math.imul(v.id + 1, 0x1772db))
  const strength = p.shieldPct * 0.01
  const reach = Math.min(0.22, v.radius * (1 + 6 * strength))
  const extentM = radiusM * reach
  const riseM = strength * Math.min(19000, extentM * (0.034 + 0.02 * rng()), p.peakKm * 3200)
  const reposeDeg = 25 + 12 * rng()
  const slope = Math.tan((reposeDeg * Math.PI) / 180)
  const phase = 100 * rng()
  const radius = 2 * Math.sin(reach / 2)
  v.shield = { extentM, riseM, reposeDeg, radius }
  return (up, distance) => {
    const arcM = 2 * radiusM * Math.asin(distance * 0.5)
    const r = arcM / extentM
    const [x, y, z] = up.map((a, i) => (a - v.up[i]) / radius)
    const n = (k) => noise(k * x + phase, k * y, k * z)
    const warp = 0.17 * n(3) + 0.045 * n(12) + 0.013 * n(43)
    const edge = 0.64 + warp
    const failure = smooth((0.38 + n(2.3) + 0.21 * n(9)) / 0.74)
    const outM = (r - edge) * extentM
    const stepM = riseM * 0.28 * failure
    const fall = smooth(0.5 + outM / Math.max(20, 0.012 * extentM))
    const flank = riseM * (0.84 * clamp(1 - r + 0.48 * warp) ** 1.75 + 0.16 * smooth((1 - r) / 0.3))
    const talusM = Math.max(0, 0.55 * stepM - Math.max(0, outM) * slope) * fall
    const runout = riseM * 0.078 * failure * fall * smooth((1 - r) / 0.22) * (1 + 0.35 * n(32) + 0.12 * n(77))
    const shelf = stepM * (1 - fall) * smooth(r / 0.52)
    const fade = smooth((1 - r) / 0.16)
    return { height: (flank + shelf + talusM + runout) * fade, looseM: (talusM + runout) * fade }
  }
}

// A province can lie inside a plate. Sample a bounded set of candidate
// sites per region. Ignore sea level so flooding never relocates a vent.
export function volcanicFields(p, structure, bedrock, noise) {
  const rng = random(p.landSeed ^ 0x5bdec)
  const features = random(p.landSeed ^ p.featureSeed ^ 0x5bded)
  const sizes = {
    'summit basin': 75000,
    'caldera complex': 160000,
    'basalt steps': 520000,
    'flood basalt': 405000,
    'peak field': 85000,
  }
  const forms = Object.keys(sizes)
  const fields = []
  const count = Math.ceil(p.provincePct / 20)
  for (let index = 0; index < count; index++) {
    let best = -Infinity,
      up
    for (let j = 0; j < 64; j++) {
      const y = rng() * 2 - 1,
        a = rng() * Math.PI * 2,
        r = Math.sqrt(1 - y * y)
      const point = [Math.sin(a) * r, y, Math.cos(a) * r]
      const s = structure(point)
      if (fields.some((f) => dot(f.v.up, point) > 0.87)) continue
      const score = s.level - 2 * (s.convergence + s.rift)
      if (score > best) {
        best = score
        up = point
      }
    }
    if (!up) continue
    const kind = forms.splice(Math.floor(features() * forms.length), 1)[0]
    const span = sizes[kind]
    const radius = Math.min(0.18, (span * (0.8 + 0.4 * features())) / (p.radiusKm * 1000))
    const radiusM = radius * p.radiusKm * 1000
    const reliefM = Math.min(radiusM * 0.065, p.peakKm * (kind === 'peak field' ? 650 : 390))
    const v = {
      id: 70000 + index,
      up,
      type: 'province',
      form: kind,
      radius,
      radiusM,
      reliefM,
      rim: 0,
      plates: [structure(up).plate],
      heading: features() * 2 * Math.PI,
      wear: p.wearPct * 0.01,
      lobes: [],
      datumM: bedrock(up),
    }
    fields.push({ v, profile: fieldProfile(v, noise, random(p.featureSeed ^ Math.imul(v.id, 0x9e3779b1))) })
  }
  return fields
}

function fieldProfile(v, noise, rng) {
  const { form, heading, up, lobes, wear, reliefM } = v
  const [axis, across] = frame(up, heading)
  const phase = 100 * rng()
  const peaks = form === 'peak field'
  const flood = form === 'flood basalt'
  const stepped = form === 'basalt steps'
  if (peaks || form === 'summit basin') {
    for (let i = 0; i < 42; i++) {
      const x = (rng() - 0.5) * 1.46,
        y = (rng() - 0.5) * 0.8 + 0.18 * Math.sin(6 * x)
      if (Math.hypot(x, y) < (peaks ? 0.33 : 0.16)) continue
      lobes.push([x, y, 0.023 + 0.064 * rng(), 0.036 + 0.12 * rng()])
    }
  }
  if (form === 'caldera complex') {
    for (const t of [-1, 0, 1])
      lobes.push([t * 0.27, 0.1 * (rng() - 0.5), 0.22 + 0.1 * rng(), 0.22 + 0.2 * rng()])
  }
  return (point, d, hostM) => {
    const delta = point.map((q, i) => (q - up[i]) / v.radius)
    const x = dot(axis, delta),
      y = dot(across, delta)
    const n = (k, b = 0) => noise(k * x, k * y, phase + b)
    const a = x + 0.12 * n(4) + 0.04 * n(13) + 0.01 * n(47)
    const b = y + 0.11 * n(4, 1) + 0.036 * n(12, 1) + 0.01 * n(37, 1)
    const grain = n(24) + 0.48 * n(57) + 0.23 * n(115)
    const taper = smooth((1 - d) / 0.2)
    if (stepped || flood) {
      // Stacked flow fronts pool against the local substrate. Break a
      // plateau into benches or send a long tongue through low ground.
      const valley = b - 0.13 * Math.sin(a * 5)
      const r = flood
        ? Math.min(Math.hypot(a * 1.08, valley * 4.7), Math.hypot((a + 0.38) * 2.1, b * 2.6))
        : Math.hypot(a, b * 1.19)
      const cut = bell((b + 0.16 * Math.sin(5 * a) + 0.11 * n(8, 4)) / 0.044)
      const count = stepped ? 7 : 4
      let top = 0
      for (let i = 0; i < count; i++) {
        // Successive fronts overrun different parts of earlier lobes.
        const t = i / count
        const reach = stepped
          ? Math.min(
              Math.hypot((a + 0.17 - 0.32 * t) * 1.1, b * 1.28),
              Math.hypot((a - 0.35) * 1.75, (b - 0.21) * 2.1) + 0.1,
            )
          : r
        const front = 0.82 - 0.42 * t + 0.16 * n(4, 9 + i) + 0.05 * n(12, 9 + i)
        top += smooth((front - reach - 0.26 * wear * cut) / (0.04 + 0.05 * wear)) / count
      }
      const level = v.datumM + reliefM * (top - 0.16 * x + 0.006 * grain)
      return taper * smooth(top * count) * Math.min(1.45 * reliefM, Math.max(0, level - hostM))
    }
    let h
    if (form === 'caldera complex') {
      h = 0.59 * smooth((0.88 - Math.hypot(a, b * 1.4)) / 0.46)
      let collapse = 0
      for (const [u, w, r, drop] of lobes) {
        const t = Math.hypot(a - u, (b - w) * 1.26) / r
        collapse = Math.max(collapse, drop * smooth((1 - t) / 0.18) - 0.12 * bell(t / 0.44))
      }
      h -= collapse
    } else {
      if (peaks) {
        const r = Math.hypot(a, b)
        const basin = bell((b - 0.12 * a) / 0.088) * smooth((a + 0.09) / 0.18)
        h = smooth(1 - r / 0.47) ** 1.55 * (1 - 0.82 * basin) * (0.95 + 0.32 * n(14))
      } else {
        const r = Math.hypot(a, b * 1.57)
        h =
          0.78 * smooth(1 - r / 0.91) ** 1.6 - 0.36 * smooth((0.145 - Math.hypot(x + 0.02 * n(14), y)) / 0.04)
      }
      for (const [u, w, r, rise] of lobes) {
        const t = Math.hypot(x - u, y - w) / r
        if (t < 1) h += rise * (smooth(1 - t) ** 1.9 - 0.38 * bell(t / 0.19))
      }
    }
    return reliefM * taper * Math.max(0, h) * (1 + 0.032 * grain - 0.17 * wear * bell(5 * n(9, 6)))
  }
}
