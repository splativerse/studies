import { add, scale, unit, cross, dot, norm } from '../../atlas/field.js'
import { size, defaults } from './bezier.js'
const dist = (a, b) => norm(add(a, b, -1))
const interpolate = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)
function clip(polygon, normal, limit) {
  const result = []
  let a = polygon.at(-1),
    d = dot(normal, a) - limit
  for (const b of polygon) {
    const e = dot(normal, b) - limit
    if (d <= 0 !== e <= 0) result.push(interpolate(a, b, d / (d - e)))
    if (e <= 0) result.push(b)
    a = b
    d = e
  }
  return result
}
// A finite Voronoi face is the A/B bisector clipped by the box and
// every other site's nearer-to-A half-space. Build each shared edge once.
export function network(sites) {
  const faces = [],
    edges = new Map(),
    nodes = new Map()
  const key = (p) => p.map((x) => Math.round(x * 1e6)).join(',')
  const box = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
    [-1, 0, 0],
    [0, -1, 0],
    [0, 0, -1],
  ]
  for (let i = 0; i < sites.length; i++) {
    const a = sites[i]
    const planes = sites.map((b) => [add(b, a, -1), (dot(b, b) - dot(a, a)) / 2])
    for (let j = i + 1; j < sites.length; j++) {
      const b = sites[j],
        mid = interpolate(a, b, 0.5),
        n = unit(planes[j][0])
      const u = unit(cross(n, Math.abs(n[1]) < 0.8 ? [0, 1, 0] : [1, 0, 0])),
        v = cross(n, u)
      let polygon = [
        [-4, -4],
        [-4, 4],
        [4, 4],
        [4, -4],
      ].map(([x, y]) => add(add(mid, u, x), v, y))
      for (const plane of box) polygon = clip(polygon, plane, 1)
      for (let k = 0; k < sites.length && polygon.length; k++) {
        if (k !== i && k !== j) polygon = clip(polygon, ...planes[k])
      }
      if (polygon.length < 3) continue
      const center = scale(
        polygon.reduce((sum, p) => add(sum, p), [0, 0, 0]),
        1 / polygon.length,
      )
      for (let k = 0; k < polygon.length; k++) {
        const x = polygon[k],
          y = polygon[(k + 1) % polygon.length]
        const area = norm(cross(add(x, center, -1), add(y, center, -1))) / 2
        if (area < 1e-10) continue
        const cut = box.some((d) => dot(x, d) > 0.999999 && dot(y, d) > 0.999999)
        faces.push({ center, x, y, weight: area, cut })
        // Box cuts are not physical bridges or junctions.
        if (cut) continue
        edges.set([key(x), key(y)].sort().join('/'), { x, y, weight: dist(x, y) })
        for (const q of [x, y]) if (q.every((t) => Math.abs(t) < 0.999999)) nodes.set(key(q), q)
      }
    }
  }
  return { faces, edges: [...edges.values()], nodes: [...nodes.values()] }
}
function chooser(list) {
  let total = 0
  const ends = list.map((q) => (total += q.weight))
  return (t) => {
    let lo = 0,
      hi = ends.length - 1
    while (lo < hi) {
      const m = (lo + hi) >> 1
      if (t * total < ends[m]) hi = m
      else lo = m + 1
    }
    return list[lo]
  }
}
// Warp every point with the same smooth 3D displacement. Endpoints are
// shared. Interpolating at thirds gives a cubic for each short span.
function deform([x, y, z], bend) {
  const a = 0.074 * bend
  return [
    x + a * Math.sin(5 * y + 2 * z) * Math.cos(4 * z),
    y + a * Math.sin(5 * z - 2 * x) * Math.cos(4 * x),
    z + a * Math.sin(5 * x + 2 * y) * Math.cos(4 * y),
  ]
}
export function span(x, y, bend) {
  const a = deform(x, bend),
    d = deform(y, bend)
  const b = deform(interpolate(x, y, 1 / 3), bend),
    c = deform(interpolate(x, y, 2 / 3), bend)
  const handle = (a, b, c, d) => a.map((v, k) => (-5 * v + 18 * b[k] - 9 * c[k] + 2 * d[k]) / 6)
  return [a, handle(a, b, c, d), handle(d, c, b, a), d]
}
export function web(c, p) {
  const { rand, scatter, put } = c,
    { count: N, spread: s } = p
  const { bend, reach } = { ...defaults, ...p }
  const sites = Array.from({ length: Math.round(12 + 24 * p.structure) }, () => [
    rand() * 2 - 1,
    rand() * 2 - 1,
    rand() * 2 - 1,
  ])
  const { faces, edges, nodes } = network(sites)
  const face = chooser(faces),
    edge = chooser(edges)
  const sweeps = new Float32Array(N * size)
  const budget = Math.min(1.65, Math.max(0.64, (8000 / N) ** 0.31))
  const fine = p.detail ?? 0.28
  for (let i = 0; i < N; i++) {
    const which = rand()
    const kind = p.id === 'walls' ? 1 : which < 0.04 ? 0 : which < 0.34 ? 1 : which < 0.87 ? 2 : 3
    const grain = rand()
    const diffuse = grain < 0.27
    const thread = grain > 0.66
    if (kind === 0 || (kind === 3 && nodes.length)) {
      const node = kind === 3
      const q = node
        ? deform(nodes[Math.floor(rand() * nodes.length)], bend)
        : [rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1]
      put(
        add(q, scatter(0.016 * s)),
        (0.002 + 0.023 * grain ** 3) * budget * s,
        (node ? 1.6 : 0.06) / N,
        node ? [1, 0.56, 0.22] : [0.3, 0.55, 1],
        undefined,
        1,
        1,
      )
      continue
    }
    const wall = kind === 1
    let a,
      b,
      rim = 0
    if (wall) {
      const f = face(rand())
      // Put some of the surface density along each sheet's outer rim.
      const k = thread && !f.cut ? 0 : Math.floor(3 * rand()),
        v = [f.center, f.x, f.y]
      const t = thread && !f.cut ? 1 - 0.68 * rand() ** 3 : Math.sqrt(rand())
      rim = k === 0 && !f.cut ? t ** 7 : 0
      a = interpolate(v[k], v[(k + 1) % 3], t)
      b = interpolate(v[k], v[(k + 2) % 3], t)
    } else {
      const e = edge(rand())
      a = e.x
      b = e.y
    }
    const length = dist(a, b)
    const t = rand(),
      half = Math.min(
        0.5,
        (reach * (wall ? 0.155 : 0.174) * (thread ? 0.16 + 0.57 * rand() ** 2 : 0.67 + 0.7 * rand())) /
          (length + 1e-10),
      )
    const left = Math.max(0, t - half),
      right = Math.min(1, t + half)
    const curve = span(interpolate(a, b, left), interpolate(a, b, right), bend)
    const offset = scatter((wall ? 0.006 : 0.014) * s * (diffuse ? 2 : thread ? 1.05 : 0.5))
    const points = curve.map((q) => add(q, offset))
    const width =
      (wall ? 0.013 : 0.009) *
      budget *
      s *
      (diffuse ? 2.15 : thread ? 0.22 + 0.28 * rand() : 0.58 + 0.57 * rand()) *
      (1.2 - 0.58 * fine)
    const weight =
      (wall ? 0.74 : 0.92) * (diffuse ? 1.6 - 1.45 * fine : thread ? 0.31 + 0.76 * fine : 0.81 + 0.27 * fine)
    const tint = wall
      ? [0.24 + 0.63 * rim, 0.43 + 0.27 * rim, 0.92 - 0.44 * rim]
      : thread
        ? [0.87, 0.85, 1]
        : [0.24, 0.64, 1]
    deposit(put, sweeps, i, points, width, weight / N, tint)
  }
  return { ...c.finish(), sweeps }
}

function deposit(put, sweeps, i, points, width, mass, tint) {
  sweeps.set([width, ...points.flat()], i * size)
  // One straight comparison ellipsoid with the same integrated weight.
  const center = [0, 1, 2].map(
    (k) => 0.2 * (points[0][k] + points[3][k]) + 0.3 * (points[1][k] + points[2][k]),
  )
  const chord = add(points[3], points[0], -1)
  put(center, width, mass, tint, chord, Math.hypot(1, norm(chord) / (Math.sqrt(20) * width)), 1)
}

// Lay overlapping segments along the same bridges, with a denser
// concentration of compact galaxies at each end.
export function bridges(c, p, clumps) {
  const { rand, put, scatter } = c,
    { count: N, spread: s } = p
  const { bend, reach } = { ...defaults, ...p }
  const sweeps = new Float32Array(N * size)
  const scale = Math.min(1.65, (8000 / N) ** 0.28)
  for (let i = 0; i < N; i++) {
    const j = Math.floor(rand() * (clumps.length - 1))
    const a = clumps[j].center,
      b = clumps[j + 1].center
    const t = rand(),
      fine = rand() < (p.detail ?? 0.28) * 0.5 + 0.14
    if (rand() < 0.25) {
      put(
        add(t < 0.5 ? a : b, scatter(0.032 * s)),
        (0.002 + rand() ** 3 * 0.015) * scale,
        0.68 / N,
        [1, 0.73, 0.44],
        undefined,
        1,
        1,
      )
      continue
    }
    const half = (reach * (fine ? 0.035 : 0.16) * (0.4 + rand())) / (dist(a, b) + 1e-8)
    const offset = scatter(s * (0.013 + rand() * 0.033))
    const points = span(
      interpolate(a, b, Math.max(0, t - half)),
      interpolate(a, b, Math.min(1, t + half)),
      bend,
    ).map((q) => add(q, offset))
    deposit(
      put,
      sweeps,
      i,
      points,
      scale * s * (fine ? 0.0025 : 0.008 + 0.016 * rand()),
      (0.29 + Math.abs(t - 0.5)) / N,
      fine ? [0.69, 0.81, 1] : [0.23, 0.52, 1],
    )
  }
  return { ...c.finish(), sweeps }
}
