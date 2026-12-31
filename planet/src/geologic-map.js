// A shared regional survey on the tangent cube. Each mesh edge owns a
// crossing, even where two rotated faces meet. Join the resulting segments
// before converting to longitude and latitude for interchange.
import { direction, pageSize } from './cube.js'
import { featureIndex } from './features.js'
const unit = (v) => {
  const r = Math.hypot(...v)
  return v.map((t) => t / r)
}
const between = (a, b, t) => unit(a.map((x, k) => x + (b[k] - x) * t))
const distance = (a, b) => Math.hypot(...a.map((x, k) => x - b[k]))
const degrees = 180 / Math.PI
// Keep platform-specific trigonometric roundoff out of the interchange.
const lonlat = ([x, y, z]) =>
  [Math.atan2(x, z) * degrees, Math.asin(Math.max(-1, Math.min(1, y))) * degrees].map((v) => +v.toFixed(7))

function line(points) {
  const parts = [[lonlat(points[0])]]
  for (let i = 1; i < points.length; i++) {
    const a = parts.at(-1).at(-1),
      b = lonlat(points[i])
    if (Math.abs(a[0] - b[0]) > 180) {
      const lon = a[0] > 0 ? 180 : -180
      const t = points[i - 1][0] / (points[i - 1][0] - points[i][0])
      const lat = lonlat(between(points[i - 1], points[i], t))[1]
      parts.at(-1).push([lon, lat])
      parts.push([[-lon, lat]])
    }
    parts.at(-1).push(b)
  }
  return parts.length === 1
    ? { type: 'LineString', coordinates: parts[0] }
    : { type: 'MultiLineString', coordinates: parts }
}

function survey(layers, emit, n, ground) {
  const vertices = new Map(),
    edges = new Map(),
    groups = new Map()
  function vertex(up) {
    // Reversed cube edges have tiny trig differences at this non-dyadic
    // survey resolution. Snap the lookup key only, keeping the first direction.
    const key = up.map((v) => Math.round(v * 1e10)).join()
    if (!vertices.has(key))
      vertices.set(key, { up, id: vertices.size, s: { ...layers.sample(up), height: ground(up) } })
    return vertices.get(key)
  }
  function edge(a, b) {
    if (a.id > b.id) return edge(b, a)
    const id = a.id * 1e6 + b.id
    if (!edges.has(id)) edges.set(id, new Map())
    return edges.get(id)
  }
  function segment(kind, key, properties, a, b) {
    if (!groups.has(key)) groups.set(key, { kind, properties, adj: new Map() })
    const { adj } = groups.get(key)
    for (const [u, v] of [
      [a, b],
      [b, a],
    ]) {
      if (!adj.has(u)) adj.set(u, new Set())
      adj.get(u).add(v)
    }
  }
  const contours = [
    ['coast', 'height', 0],
    ['plain', 'basinMask', 0.5],
    ['basalt', 'basaltM', 100],
    ['sheet', 'blanketM', 100],
    ['uplift', 'upliftM', 500],
    ['collision', 'orogenM', 750],
    ['basin', 'fillM', 200],
    ['retreat', 'marginM', -50],
  ]
  function triangle(a, b, c) {
    const pairs = [
      [a, b],
      [b, c],
      [c, a],
    ]
    const cuts = []
    for (const [u, v] of pairs) {
      if (u.s.plate === v.s.plate) continue
      const cache = edge(u, v)
      if (!cache.has('plate')) {
        let lo = 0,
          hi = 1
        for (let i = 0; i < 10; i++) {
          const mid = (lo + hi) / 2
          if (layers.structure(between(u.up, v.up, mid)).plate === u.s.plate) lo = mid
          else hi = mid
        }
        cache.set('plate', between(u.up, v.up, (lo + hi) / 2))
      }
      const plates = [u.s.plate, v.s.plate].sort((i, j) => i - j)
      cuts.push({ plates, up: cache.get('plate') })
    }
    if (cuts.length === 2)
      segment('contact', 'plate' + cuts[0].plates, { plates: cuts[0].plates }, cuts[0].up, cuts[1].up)
    if (cuts.length === 3) {
      const joint = unit(a.up.map((x, k) => x + b.up[k] + c.up[k]))
      for (const cut of cuts) segment('contact', 'plate' + cut.plates, { plates: cut.plates }, cut.up, joint)
    }
    for (const [kind, field, thresholdM] of contours) {
      const points = []
      for (const [u, v] of pairs) {
        const x = u.s[field] ?? 0,
          y = v.s[field] ?? 0
        if (x > thresholdM === y > thresholdM) continue
        const cache = edge(u, v)
        if (!cache.has(kind)) cache.set(kind, between(u.up, v.up, (thresholdM - x) / (y - x)))
        points.push(cache.get(kind))
      }
      if (points.length === 2) segment(kind, kind, { field, thresholdM }, ...points)
    }
  }
  for (let face = 0; face < 6; face++) {
    let row
    for (let j = 0; j <= n; j++) {
      const next = []
      for (let i = 0; i <= n; i++) {
        next.push(vertex(direction(face, i, j, n)))
        if (i && j) {
          triangle(row[i - 1], row[i], next[i])
          triangle(row[i - 1], next[i], next[i - 1])
        }
      }
      row = next
    }
  }
  const counts = {}
  for (const { kind, properties, adj } of groups.values()) {
    function trace(start) {
      const path = [start]
      let u = start
      while (adj.get(u).size) {
        const v = adj.get(u).values().next().value
        adj.get(u).delete(v)
        adj.get(v).delete(u)
        path.push(v)
        u = v
        if (u === start) break
      }
      if (path.length < 2) return
      const index = counts[kind] ?? 0
      counts[kind] = index + 1
      emit(kind, index, path, properties)
    }
    for (const [point, links] of adj) if (links.size === 1) trace(point)
    for (const [point, links] of adj) if (links.size) trace(point)
  }
}

export function geologicMap(layers, terrainId, radiusM, ground) {
  if (!layers) throw Error('Choose a plate terrain with relief for the geologic map')
  const resolution = 72,
    features = [],
    pieces = []
  function emit(kind, id, path, properties, radius = 0) {
    const geometry = path.length === 1 ? { type: 'Point', coordinates: lonlat(path[0]) } : line(path)
    properties = Object.fromEntries(
      Object.entries(properties).map(([k, v]) => [k, typeof v === 'number' ? +v.toFixed(6) : v]),
    )
    const feature = { type: 'Feature', id: kind + '/' + id, properties: { kind, ...properties }, geometry }
    features.push(feature)
    if (path.length === 1) pieces.push({ feature, up: path[0], radius })
    for (let i = 1; i < path.length; i++)
      pieces.push({ feature, up: path[i - 1], radius: radius + distance(path[i - 1], path[i]) })
  }
  survey(layers, emit, resolution, ground)
  for (const {
    up,
    id,
    type,
    form,
    round,
    heading,
    lobes,
    datumM,
    shield,
    radius,
    sheetRadius,
    radiusM,
    reliefM,
    plates,
    rim,
    wear = 0,
  } of layers.vents)
    emit(
      'vent',
      id,
      [up],
      {
        type,
        ...(form ? { form, round, heading, lobes } : {}),
        ...(shield ? { shield } : {}),
        ...(datumM !== undefined ? { datumM } : {}),
        plates,
        radiusM,
        reliefM,
        rimM: rim * radiusM,
        wear,
        ...(sheetRadius ? { sheetRadius } : {}),
      },
      Math.max(sheetRadius ?? radius, shield?.radius ?? 0),
    )
  for (const {
    up,
    id,
    radius,
    radiusM,
    rim,
    peak,
    depthM,
    wear,
    style,
    event,
    member,
    age,
    buried,
    pre,
    post,
    along,
  } of layers.impacts)
    emit(
      'impact',
      id,
      [up],
      {
        rimM: rim * radiusM,
        peak,
        depthM,
        wear,
        style,
        event,
        member,
        age,
        buried,
        pre,
        post,
        along: along.map((v) => +v.toFixed(7)),
      },
      radius,
    )
  for (const { id, group, curve, widthM, depthM } of layers.fractures)
    emit('fracture', id, curve, { group, widthM, depthM }, (1.8 * widthM) / radiusM)
  for (const { id, curve, widthM, depthM } of layers.gorges)
    emit('gorge', id, curve, { widthM, depthM }, (1.7 * widthM) / radiusM)
  const near = featureIndex(
    pieces,
    (p) => p.up,
    (p) => p.radius,
  )
  return (face, x, z, level = 0) => {
    let selected = features
    if (face !== undefined) {
      const n = pageSize(face, x, z, level)
      const hits = near(direction(face, x + 0.5, z + 0.5, n), Math.PI / (2 * n))
      selected = [...new Set(hits.map((h) => h.feature))].sort((a, b) => (a.id < b.id ? -1 : 1))
    }
    return {
      type: 'FeatureCollection',
      revision: 'planet-geology-v1',
      terrainId,
      radiusM,
      resolution,
      features: selected,
    }
  }
}
