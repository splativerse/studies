import { environment } from './climate.js'
import { omega, derive, stream, tau, clamp } from './model.js'

export function groupSpeed(p, k, h = p.depth) {
  const a = (p.tension * 0.001) / p.rho,
    b = Math.tanh(k * h)
  return (
    ((p.gravity + 3 * a * k * k) * b + (p.gravity * k + a * k ** 3) * h * (1 - b * b)) /
    (2 * omega(p, k, h))
  )
}
function refract(p, f, h) {
  let lo = 0,
    hi = (f * f) / p.gravity + f / Math.sqrt(p.gravity * h)
  while (omega(p, hi, h) + hi * p.current < f) hi *= 2
  for (let i = 0; i < 34; i++) {
    const k = (lo + hi) * 0.5
    if (omega(p, k, h) + k * p.current > f) hi = k
    else lo = k
  }
  return (lo + hi) * 0.5
}
// A one-dimensional finite-volume balance per metre of wave front.
// Transport intrinsic energy with the frequency ratio across a current.
// The resulting exchange is booked separately as work by the mean flow.
export function tank(p, seed) {
  // Predict mean steady dissipation before the thermal exposure, then
  // recompute waves in the updated environment. A pulse starts afterwards.
  let heat = 0
  if (!p.packet && p.hours > 0) {
    const pre = solveTank({ ...p, event: undefined }, seed, environment({ ...p, hours: 0 }))
    const b = pre.advance(0)
    heat = (b.visc + b.breaking + 0.5 * b.ice) / pre.length
  }
  return solveTank(p, seed, environment(p, heat))
}
function solveTank(p, seed, env) {
  const info = derive(p),
    rand = stream(seed)
  const angle = (p.heading * tau) / 360,
    ux = Math.cos(angle),
    uz = Math.sin(angle)
  const length = p.span * (Math.abs(ux) + Math.abs(uz)),
    N = 96,
    dx = length / N
  const wind = Math.max(0, p.wind * Math.cos((p.windAngle * tau) / 360) - p.current)
  const stress = 0.0013 * env.air * wind ** 2 * (1 - env.cover)
  const h0 = p.depth,
    nu = env.viscosity / p.rho
  const col = Array.from({ length: N }, (_, j) => {
    const d = h0 * (1 - (p.shelf * 0.01 * (j + 0.5)) / N)
    const depth = Math.max(0.001 * d, d - env.bedIce - env.cover * env.layer)
    return { depth, hs: 0, power: 0, break: 0, stored: 0 }
  })
  const ratios = [0.69, 0.8, 0.9, 1, 1.115, 1.26, 1.48, 1.9, 2.55, 3.4, 4.65, 6.3]
  const weights = ratios.map((r) => Math.exp(-0.5 * ((r - 1) / 0.2) ** 2))
  const total = weights.reduce((a, b) => a + b)
  const incident = 0.095 * info.wave * p.force * 0.01
  let maxSpeed = 0,
    maxTime = 0
  const bands = ratios.map((r, b) => {
    const k0 = info.k * r,
      w0 = omega(p, k0),
      freq = w0 + p.current * k0
    const source =
      (((p.rho * p.gravity + 0.001 * p.tension * k0 * k0) * (incident / 4) ** 2 * weights[b]) / total) *
      (groupSpeed(p, k0) + p.current)
    let phase = rand() * tau,
      travel = 0,
      prior = w0
    const cross = (rand() - 0.5) * 3.1 * r ** 0.7,
      offset = rand() * tau
    const cells = col.map(({ depth }, j) => {
      const k = refract(p, freq, depth),
        w = omega(p, k, depth)
      const speed = groupSpeed(p, k, depth) + p.current,
        ratio = p.current ? w / prior : 1
      prior = w
      maxSpeed = Math.max(maxSpeed, speed)
      const stiffness = p.rho * p.gravity + 0.001 * p.tension * k * k
      const c = w / k
      const rainPower =
        p.event && b >= 7 ? (p.event.impactJm2 / p.event.durationS) * 0.04 * (1 - env.cover) : 0
      const windPower =
        stress * wind * 0.08 * clamp(1 - c / Math.max(wind, 1e-8)) * (b >= 7 ? 0.16 : 0.2 / 7)
      const visc = 4 * nu * k * k
      const bed = (0.015 * p.drag * 0.01 * w) / Math.max(0.08, Math.sinh(Math.min(30, 2 * k * depth)))
      const ice = env.cover * speed * (0.42 * k + 1 / length)
      const cell = {
        k,
        w,
        ratio,
        speed,
        stiffness,
        visc,
        bed,
        ice,
        windPower,
        rainPower,
        phase: phase + 0.5 * k * dx,
        travel: travel + (0.5 * dx) / speed,
        E: 0,
        A: 0,
      }
      phase += k * dx
      travel += dx / speed
      return cell
    })
    maxTime = Math.max(maxTime, travel)
    return { cells, source, freq, cross, offset, r, travel }
  })
  const dt = (0.86 * dx) / maxSpeed
  const duration = 2.8 * info.period
  let index = 0,
    budget
  // Steady mode marches across the basin. Transient mode uses the same
  // fluxes with upwind advection and implicit linear sinks.
  function solve(steady, pulse) {
    const b = {
      incoming: 0,
      wind: 0,
      rain: 0,
      current: 0,
      visc: 0,
      bed: 0,
      ice: 0,
      breaking: 0,
      outgoing: 0,
      storage: 0,
    }
    for (const m of bands) {
      m.flow = m.source * pulse * (1 - env.cover)
      b.incoming += m.flow
    }
    for (let j = 0; j < N; j++) {
      let variance = 0,
        steepness = 0,
        energy = 0
      const row = col[j]
      for (const m of bands) {
        const a = m.cells[j],
          input = m.flow * a.ratio
        b.current += input - m.flow
        const feed = (a.windPower + a.rainPower) * dx
        b.wind += a.windPower * dx
        b.rain += a.rainPower * dx
        const loss = a.visc + a.bed + a.ice
        const prev = a.E
        if (!steady) m.flow = prev * a.speed
        const E = steady
          ? (input + feed) / (a.speed + loss * dx)
          : (prev + (dt / dx) * (input + feed - m.flow)) / (1 + dt * loss)
        a.E = E
        if (!steady) b.storage += ((E - prev) * dx) / dt
        b.visc += E * dx * a.visc
        b.bed += E * dx * a.bed
        b.ice += E * dx * a.ice
        variance += E / a.stiffness
        steepness += (E / a.stiffness) * a.k * a.k
        energy += E
      }
      const retain = Math.min(
        1,
        (0.65 * row.depth) ** 2 / Math.max(1e-32, 16 * variance),
        0.135 ** 2 / Math.max(1e-32, steepness),
      )
      row.hs = 4 * Math.sqrt(variance * retain)
      row.stored = energy * retain
      row.break = 0
      row.power = 0
      for (const m of bands) {
        const a = m.cells[j]
        const rate = a.E * (1 - retain) * (steady ? a.speed : dx / dt)
        if (!steady) b.storage -= rate
        row.break += rate
        a.E *= retain
        a.A = Math.sqrt((2 * a.E) / a.stiffness)
        if (steady) m.flow = a.E * a.speed
        row.power += m.flow
      }
      b.breaking += row.break
    }
    b.outgoing = col.at(-1).power
    b.residual =
      b.incoming +
      b.wind +
      b.rain +
      b.current -
      b.outgoing -
      b.storage -
      b.visc -
      b.bed -
      b.ice -
      b.breaking
    budget = b
  }
  solve(true, p.packet ? 0 : 1)
  function advance(t) {
    if (p.packet) {
      const target = Math.floor(t / dt)
      if (index > target || t > duration + 4 * maxTime) {
        if (index) solve(true, 0)
        index = 0
      }
      if (t <= duration + 4 * maxTime) {
        while (index < target) {
          const q = clamp(((index + 0.5) * dt) / duration)
          solve(false, q === 1 ? 0 : Math.sin(Math.PI * q) ** 2)
          index++
        }
      }
    }
    return budget
  }
  return { bands, col, advance, dx, dt, env, info, ux, uz, length, duration, maxTime }
}
export function transportField(p, seed, n) {
  const model = tank(p, seed)
  const { bands, col, advance, dx, env, info, ux, uz, length } = model
  const count = (n + 1) ** 2,
    arr = () => new Float32Array(count)
  const h = arr(),
    bed = arr(),
    foam = arr(),
    ice = arr(),
    s = arr(),
    l = arr()
  const noise = stream(seed ^ 0x96a8)
  const floes = Array.from({ length: 122 }, () => ({
    x: noise() * 1.16 - 0.58,
    z: noise() * 1.16 - 0.58,
    order: noise(),
  }))
  const score = arr()
  for (let z = 0, i = 0; z <= n; z++)
    for (let x = 0; x <= n; x++, i++) {
      const a = (x / n - 0.5) * p.span,
        b = (z / n - 0.5) * p.span
      const u = (a * ux + b * uz + length * 0.5) / dx - 0.5,
        v = (b * ux - a * uz) / info.wave
      s[i] = clamp(u, 0, col.length - 1.0001)
      l[i] = v
      const j = s[i] | 0,
        f = s[i] - j
      bed[i] = col[j].depth * (1 - f) + col[j + 1].depth * f
      // Broken floe mask. Energy sees the mean cover over the entire fetch.
      const X = a / p.span,
        Z = b / p.span
      if (env.cover > 0) {
        let first = Infinity,
          second = Infinity,
          rank = 0
        for (const site of floes) {
          const r = (X - site.x) ** 2 + (Z - site.z) ** 2
          if (r < first) {
            second = first
            first = r
            rank = site.order
          } else if (r < second) second = r
        }
        const gap = Math.sqrt(second) - Math.sqrt(first)
        score[i] = rank + 0.4 * Math.exp(-gap * 140) + 0.025 * noise()
      }
    }
  if (env.cover > 0) {
    // Select the area implied by the mass budget. Gaps at cell edges
    // leave fractures until the cover closes.
    const threshold = score.slice().sort()[Math.min(count - 1, Math.floor(env.cover * count))]
    for (let i = 0; i < count; i++) ice[i] = env.cover === 1 ? 1 : clamp(0.5 + (threshold - score[i]) * 30)
  }
  const resolved = bands.map((m) => {
    const c = arr(),
      sn = arr()
    for (let i = 0; i < count; i++) {
      const j = s[i] | 0,
        a = m.cells[j],
        b = m.cells[j + 1],
        f = s[i] - j
      const phase =
        a.phase +
        (b.phase - a.phase) * f +
        m.cross * l[i] +
        0.57 * Math.sin(l[i] * 2.7 + m.offset) +
        0.22 * Math.sin(l[i] * 5.1 + m.cross)
      const fade = clamp(3 - ((a.k * (1 - f) + b.k * f) * p.span) / n)
      c[i] = fade * Math.cos(phase)
      sn[i] = fade * Math.sin(phase)
    }
    return { m, c, sn }
  })
  function frame(t) {
    const budget = advance(t)
    h.fill(0)
    for (const { m, c, sn } of resolved) {
      const co = Math.cos(m.freq * t),
        si = Math.sin(m.freq * t)
      for (let i = 0; i < count; i++) {
        const j = s[i] | 0,
          f = s[i] - j
        h[i] += (c[i] * co + sn[i] * si) * (m.cells[j].A * (1 - f) + m.cells[j + 1].A * f)
      }
    }
    let min = Infinity,
      max = -Infinity,
      sum = 0
    for (let i = 0; i < count; i++) {
      const j = s[i] | 0,
        f = s[i] - j,
        a = col[j],
        b = col[j + 1]
      const hs = Math.max(1e-10, a.hs * (1 - f) + b.hs * f)
      const breaking = (a.break * (1 - f) + b.break * f) / (1e-10 + a.power * (1 - f) + b.power * f)
      foam[i] = clamp((h[i] / hs - 0.08) * clamp(breaking * 29) * 2.5) * (1 - ice[i])
      h[i] = clamp(
        h[i] * (1 - 0.55 * ice[i]) + ice[i] * (env.ice?.freeboard ?? 0) * Math.min(bed[i], env.layer),
        -0.86 * bed[i],
        0.78 * bed[i],
      )
      min = Math.min(min, h[i])
      max = Math.max(max, h[i])
      sum += h[i]
    }
    return { h, bed, foam, ice, n, min, max, mean: sum / count, transport: model, budget }
  }
  return { info, frame, modes: bands.length }
}
