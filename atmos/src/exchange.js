import { coldFront, growthMinutes, frontLift, growColumn } from './front.js'
import { pressureAt, column, medium, ratio, K } from './parcel.js'
import { clamp, stream } from './volume.js'

// Each site represents two equal dry-air masses. Ratios are kg per kg
// dry gas. Upper/lower temperature offsets are K. Exchange is conservative
// along symmetric graph edges even where the sampling density varies.
export function links(points, reach) {
  const bins = new Map(),
    edges = [],
    weights = new Float64Array(points.length)
  points.forEach(({ x, z }, i) => {
    const a = Math.floor(x / reach),
      b = Math.floor(z / reach)
    for (let u = a - 1; u <= a + 1; u++)
      for (let v = b - 1; v <= b + 1; v++) {
        for (const j of bins.get(u + ',' + v) || []) {
          const d = Math.hypot(x - points[j].x, z - points[j].z)
          if (d >= reach) continue
          const w = 1 - d / reach
          edges.push([i, j, w])
          weights[i] += w
          weights[j] += w
        }
      }
    const key = a + ',' + b
    if (!bins.has(key)) bins.set(key, [])
    bins.get(key).push(i)
  })
  for (const e of edges) e[2] /= Math.max(1, weights[e[0]], weights[e[1]])
  return edges
}
export function mix(sites, edges, rate = 1) {
  for (const a of sites) a.changes = [0, 0, 0, 0]
  const fields = ['vapor', 'lower', 'upper', 'liquid']
  for (const [i, j, w] of edges) {
    const a = sites[i],
      b = sites[j]
    fields.forEach((key, k) => {
      const flux = (b[key] - a[key]) * w * rate * (k === 3 ? 0.12 : 0.3)
      a.changes[k] += flux
      b.changes[k] -= flux
    })
    // Adjacent cold air pushes up the warmer side of a density current.
    a.gust += w * Math.max(0, a.lower - b.lower)
    b.gust += w * Math.max(0, b.lower - a.lower)
  }
  for (const a of sites) fields.forEach((key, k) => (a[key] += a.changes[k]))
}
export function evolve(r, points) {
  const { seed, type, layers, params: p } = r
  const gas = medium(p),
    offset = p.liquid === 'water' ? K : 0
  const sites = points.map(({ x, z, pressure, spread, temperature, ground, orographic }, i) => {
    const rand = stream((seed + Math.imul(i + 1, 0x7f4a7c15)) >>> 0)
    const strength = type === 0 ? 1 : 0.32 + rand() * 0.68
    const vapor = ratio(pressure * 100, (gas.saturation(temperature + offset) * p.rh) / 100, gas)
    return {
      x,
      z,
      pressure,
      spread,
      temperature,
      ground,
      orographic,
      strength,
      lower: 0,
      upper: 0,
      vapor,
      liquid: 0,
      gust: 0,
      condensed: 0,
      evaporated: 0,
    }
  })
  const edges = r.coupled ? links(points, clamp(p.width * 4 + 6, 12, 46)) : []
  function totals() {
    let inventory = 0,
      energy = 0
    for (const a of sites) {
      inventory += a.vapor + a.liquid
      energy += gas.cp * (a.lower + a.upper) + gas.Lv * a.vapor
    }
    return { inventory, energy }
  }
  const before = totals()
  const step = r.growth ? growthMinutes : 10
  const rate = step / 10
  for (let t = 0; t <= r.minutes; t += step) {
    if (t && r.coupled) mix(sites, edges, rate)
    for (const a of sites) {
      const T = a.temperature + offset + a.lower
      const rh = clamp((a.pressure * 100 * a.vapor) / ((gas.epsilon + a.vapor) * gas.saturation(T)), 0.001, 1)
      const gust = clamp(a.gust * 0.9, 0, 1.5)
      const push = type === coldFront ? frontLift(r, a, t) : 0
      if (type === coldFront) a.frontLiftKm = push
      const local = {
        ...p,
        pressure: a.pressure,
        temp: T - offset,
        rh: 100 * rh,
        cap: Math.max(0.1, p.cap - a.ground),
        lift: push + p.lift * a.strength + gust + a.orographic,
        heat: p.heat * a.strength,
      }
      const s = column(local, 100, { ...layers, trop: layers.trop - a.ground, upper: a.upper })
      if (T <= gas.min) {
        s.depth = 0
        s.path = 0
        s.tau = 0
      }
      a.gust = 0
      a.source = s.source
      a.base = (s.base ?? 0) / 1000
      const fraction = r.growth ? growColumn(a, s, t) : 1
      if (!r.growth) a.depth = s.depth / 1000
      a.baseHpa = a.depth ? s.baseP / 100 : null
      a.top = (a.ascentM ?? s.top) / 1000
      if (p.deck) {
        a.stop = s.stop
        a.cloudTopHpa = a.depth
          ? pressureAt(s.profile, s.dz, s.base + a.depth * 1000 * (0.65 + 0.35 * a.strength)) / 100
          : null
      }
      a.work = s.work
      a.tau = s.tau * fraction ** 2
      a.free = s.free
      a.lift = s.forced / 1000
      a.rh = 100 * rh
      if (t === r.minutes) continue
      // The diagnostic column only prescribes available supply. Process a
      // fraction scaled to the integration interval, then evaporate some falling condensate.
      const supply =
        rate * Math.min(0.035 * a.vapor, ((fraction ** 2 * s.path) / (s.density * 1000)) * 0.22 * a.strength)
      const returned = Math.min(
        (a.liquid + supply) * 0.18 * rate * (1 - layers.aloft / 100),
        Math.max(0, ratio(a.pressure * 100, gas.saturation(T), gas) - a.vapor + supply) * 0.3 * rate,
        Math.max(0, ((T - gas.min) * gas.cp) / gas.Lv),
      )
      a.liquid += supply - returned
      a.vapor += returned - supply
      a.condensed += supply
      a.evaporated += returned
      a.upper += (supply * gas.Lv) / gas.cp
      a.lower -= (returned * gas.Lv) / gas.cp
    }
  }
  for (const site of sites) delete site.changes
  return { sites, edges: edges.length, before, after: totals() }
}
