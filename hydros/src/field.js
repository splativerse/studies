import { transportField } from './transport.js'
import { omega, derive, check, stream, tau, clamp } from './model.js'
// Cache time-independent phase and amplitude at a chosen spatial resolution.
// The depth ramp follows heading. Integrate k along it at constant frequency.
function shelf(p, w, k) {
  const m = 256,
    phase = new Float64Array(m + 1),
    amp = new Float64Array(m + 1)
  for (let j = 0; j <= m; j++) {
    const u = 1.5 * (j / m - 0.5)
    const h = p.depth * (1 - p.shelf * 0.01 * clamp(u + 0.5))
    let lo = k,
      hi = k * 16
    for (let i = 0; i < 23; i++) {
      const mid = 0.5 * (lo + hi)
      if (omega(p, mid, h) > w) hi = mid
      else lo = mid
    }
    const local = 0.5 * (hi + lo)
    if (j) phase[j] = phase[j - 1] + (local * p.span * 1.5) / m
    amp[j] = Math.min(2.2, Math.sqrt(local / k), h / (0.083 * p.span))
  }
  return [phase, amp]
}
export function field(p, seed, n = 128) {
  check(p, seed)
  if (!Number.isInteger(n) || n < 16 || n > 512) throw Error('Invalid resolution')
  if (p.form === 6) return transportField(p, seed, n)
  const info = derive(p),
    rand = stream(seed),
    S = p.span,
    force = p.force / 100,
    angle = (p.heading * tau) / 360
  const wind = clamp(
    (p.wind * Math.sqrt(((p.air / 1.22) * 1025) / p.rho)) / Math.sqrt(p.gravity * info.wave),
    0,
    2.4,
  )
  const modes = []
  for (let i = 0; i < 36; i++) {
    const scale = i < 7 ? 0.68 + rand() * 0.66 : 2 ** (-0.75 - (3.45 * (i - 7)) / 29)
    const k = info.k / scale,
      w = omega(p, k)
    const dir = (rand() - 0.5) * (0.38 + 1.2 * (1 - scale)) + (i % 2 && p.form === 1 ? 1.17 : 0)
    const energy = i < 7 ? (p.form === 0 ? 0.8 * wind : 1) : wind * 0.7
    const amp =
      ((force * energy * (0.06 + 0.059 * rand())) / k) * Math.exp((-2 * info.nu * k * k * tau) / w)
    const offset = rand() * tau
    const travel = p.form === 2 ? shelf(p, w, k) : null
    if (k * S > (tau * n) / 2.4 || amp < 1e-10 * S) continue
    modes.push({ k, w, amp, offset, ca: Math.cos(dir), sa: Math.sin(dir), travel })
  }
  const impacts = Array.from({ length: 6 }, () => ({ x: rand() - 0.5, z: rand() - 0.5, t: rand() * 6 }))
  const dim = n + 1,
    count = dim * dim,
    arr = () => new Float32Array(count)
  const u = arr(),
    v = arr(),
    h = arr(),
    foam = arr(),
    bed = arr()
  for (let z = 0, i = 0; z <= n; z++)
    for (let x = 0; x <= n; x++, i++) {
      const a = x / n - 0.5,
        b = z / n - 0.5
      u[i] = a * Math.cos(angle) + b * Math.sin(angle)
      v[i] = b * Math.cos(angle) - a * Math.sin(angle)
      bed[i] = p.form === 2 ? p.depth * (1 - 0.01 * p.shelf * clamp(u[i] + 0.5)) : p.depth
    }
  for (const m of modes) {
    const { k, amp, offset, ca, sa, travel } = m
    m.cos = arr()
    m.sin = arr()
    for (let i = 0; i < count; i++) {
      let phase = k * S * (ca * u[i] + sa * v[i]) + offset,
        amplitude = amp
      if (travel) {
        const at = (u[i] / 1.5 + 0.5) * 256,
          j = Math.floor(at),
          f = at - j
        phase = offset + (travel[0][j] * (1 - f) + travel[0][j + 1] * f) * ca + k * S * sa * v[i]
        amplitude *= travel[1][j] * (1 - f) + travel[1][j + 1] * f
      }
      m.cos[i] = amplitude * Math.cos(phase)
      m.sin[i] = amplitude * Math.sin(phase)
    }
    m.travel = null
  }
  const randomPhase = rand() * tau
  function frame(t) {
    h.fill(0)
    foam.fill(0)
    for (const m of modes) {
      const a = t * (m.w + m.k * p.current * m.ca)
      const f = p.form === 3 ? 0.05 : p.form >= 4 ? 0.16 : 1
      const c = Math.cos(a) * f,
        s = Math.sin(a) * f
      for (let i = 0; i < count; i++) h[i] += c * m.cos[i] + s * m.sin[i]
    }
    const r0 = 0.055,
      cycle = t / info.period
    const impactSpeed = (omega(p, info.k * 1.001) - omega(p, info.k * 0.999)) / (0.002 * info.k)
    let min = Infinity,
      max = -Infinity,
      sum = 0
    for (let i = 0; i < count; i++) {
      let y = h[i] / S
      const a = u[i],
        b = v[i]
      if (p.form === 3) {
        for (const e of impacts) {
          const age = ((cycle + e.t) % 6) * info.period
          const r = Math.hypot(a - e.x - (age * p.current) / S, b - e.z) * S
          const dist = (r - impactSpeed * age) / info.wave
          if (Math.abs(dist) < 1.7) {
            const ring =
              Math.exp(-dist * dist * 1.55 - info.damping * age) *
              Math.sin((Math.PI * age) / (6 * info.period)) ** 2
            y +=
              (((force * 0.16 * info.wave) / S) * ring * Math.cos(info.k * r - info.w * age)) /
              (1 + (3 * r) / S)
          }
        }
      } else if (p.form === 4) {
        const r = Math.hypot(a, b),
          theta = Math.atan2(b, a)
        const speed = p.current * force
        const depth = Math.min(0.85 * p.depth, speed ** 2 / p.gravity)
        const q = r / r0
        const well = q < 1 ? 1 - 0.5 * q * q : 0.5 / (q * q)
        const spiral = Math.sin(
          3 * theta + 18 * Math.log(1 + q) - (3 * t * speed) / (r0 * S * (1 + q * q)) + randomPhase,
        )
        y += (depth / S) * (-well + (0.06 * spiral * q) / (1 + q * q))
        foam[i] = clamp(0.8 * spiral - 0.2) * Math.exp(-2 * r) * force * clamp(speed)
      } else if (p.form === 5) {
        const x = a - (t * p.current) / S
        const channel = b + 0.043 * Math.sin(12 * a + randomPhase)
        const flow = Math.exp(-14 * channel * channel)
        const fold = Math.sin(
          42 * x + 54 * channel * channel + 1.4 * Math.sin(12 * b + 10 * x) + randomPhase,
        )
        const grain = Math.sin(74 * x + 8 * b + 2 * Math.cos(17 * b - 4 * x))
        const height =
          force *
          Math.min(0.1, p.current ** 2 / (p.gravity * S) + (0.12 * p.depth) / S) *
          Math.tanh((p.current / Math.sqrt(p.gravity * p.depth)) * 8)
        y +=
          height *
          flow *
          (0.6 * fold + 0.22 * grain + 0.19 * Math.sin(138 * x + 7 * Math.sin(6 * b + 4 * x)))
        foam[i] = force * flow * clamp(0.38 + 0.36 * fold + 0.3 * grain)
      } else {
        const steep = clamp((14 * Math.abs(y) * S) / info.wave)
        y += 0.38 * Math.abs(y) * steep
        foam[i] = clamp((26 * y * S) / info.wave - 0.75)
      }
      h[i] = Math.max(-0.94 * bed[i], Math.min(0.63 * bed[i], y * S))
      min = Math.min(min, h[i])
      max = Math.max(max, h[i])
      sum += h[i]
    }
    return { h, foam, bed, n, min, max, mean: sum / count }
  }
  return { frame, info, modes: modes.length }
}
