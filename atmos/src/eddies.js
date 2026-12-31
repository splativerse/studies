// Subgrid transport. Integrate a frozen tangent field for a
// bounded distance upstream, independent of camera, grid face or seek history.
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js'
import { sample, seconds, stormTracks, stride } from './flow.js'
import { clamp, stream } from './volume.js'
const mix = (a, b, t) => a + (b - a) * t

// Both surface masks share the same raw wind snapshot. Tie the sampler's
// lifetime to that array so repeated maps and parcel queries reuse its bins.
const samplers = new WeakMap()
export function cloudEddies(field) {
  if (field.eddy) return field.eddy
  const { pressure, eddyPct, humidity } = field.settings
  if (!pressure || !eddyPct || !humidity) return
  const prior = samplers.get(field.data)
  const gas = !!field.belts
  if (prior?.settings === field.settings && prior.tick === field.tick && prior.gas === gas) return prior.at
  const at = eddyField(
    { settings: field.settings, tick: field.tick, data: field.data, belts: gas },
    { strength: eddyPct / 100, fast: true },
  )
  samplers.set(field.data, { settings: field.settings, tick: field.tick, gas, at })
  return at
}

const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x))
export function eddyField(field, { withSpin = true, strength = 1, fast = false } = {}) {
  const p = field.settings,
    gas = !!field.belts
  // The offline comparison also supports a longer trace with fresh coarse
  // samples at every half step. Both paths use identical eddy locations.
  const steps = fast ? (gas ? 8 : 4) : gas ? 14 : 7
  const noise = new SimplexNoise({ random: stream(p.seed ^ 0x9d733) })
  const rng = stream(p.seed ^ 0x19834)
  const t = field.tick * p.drift
  // Direct indexing avoids a Map lookup for every half step. Clamp only the
  // support boxes, leaving the three Cartesian coordinates seam-free.
  const bins = new Array(45 ** 3)
  const cell = (x) => Math.floor(22 * (clamp(x, -1, 1) + 1))
  const key = (x, y, z) => (x * 45 + y) * 45 + z
  function add(x, y, z, r, turn) {
    // Limit the angle per step for extreme spin and polar settings.
    const item = { x, y, z, turn: clamp(turn, -steps, steps), rr: 1 / (r * r) }
    for (let a = cell(x - r); a <= cell(x + r); a++)
      for (let b = cell(y - r); b <= cell(y + r); b++)
        for (let c = cell(z - r); c <= cell(z + r); c++) {
          const k = key(a, b, c)
          const bucket = (bins[k] ??= [])
          bucket.push(item)
        }
  }
  // Circulation is prescribed at the existing storm locations. The extra
  // tangential velocity is a function only of distance around each axis.
  if (withSpin) {
    for (const e of stormTracks(p, field.tick)) {
      const polar = /^[NS]/.test(e.slot)
      const turn = polar ? 7 + 17 * rng() : gas ? 6 : 5
      add(...e.xyz, e.scale * (polar ? 0.47 + 0.48 * rng() : 0.56), e.spin * turn * e.strength)
    }
    if (gas && p.polar) for (const s of [-1, 1]) add(0, s, 0, 0.165, -s * 8 * p.polar)
    // Staggered scales of small, counter-rotating eddies on the whole sphere.
    for (const [count, size] of [
      [1200, 0.08],
      [4200, 0.036],
    ]) {
      for (let i = 0; i < count; i++) {
        const y = rng() * 2 - 1,
          r = Math.sqrt(1 - y * y)
        const a = 2 * Math.PI * rng() + t * (0.004 + 0.003 * y)
        const turn = (rng() - 0.5) * 8 * (gas ? 0.22 + 0.78 * smooth((Math.abs(y) - 0.55) / 0.32) : 0.8)
        add(r * Math.cos(a), y, r * Math.sin(a), size * (0.67 + 0.6 * rng()), turn)
      }
    }
  }
  const tmp = new Float64Array(stride),
    v = new Float64Array(3)
  const duration = ((gas ? 3.25 : 2.1) * seconds) / (p.radiusKm * 1000)
  function velocity(x, y, z) {
    v[0] = tmp[0] * duration
    v[1] = tmp[1] * duration
    v[2] = tmp[2] * duration
    if (!withSpin) return
    const hits = bins[key(cell(x), cell(y), cell(z))]
    if (!hits) return
    for (const e of hits) {
      const u = 1 - 2 * (1 - x * e.x - y * e.y - z * e.z) * e.rr
      if (u <= 0) continue
      const k = e.turn * u * u
      v[0] += k * (e.y * z - e.z * y)
      v[1] += k * (e.z * x - e.x * z)
      v[2] += k * (e.x * y - e.y * x)
    }
  }
  const cs = Math.cos(t * 0.006),
    sn = Math.sin(t * 0.006)
  return (x, y, z, w) => {
    const polar = gas ? strength * smooth((Math.abs(y) - 0.6) / 0.3) : 0
    if (gas && !polar) return
    const h = 1 / steps
    for (let i = 0; i < steps; i++) {
      // The coarse flow varies slowly across a small eddy. Reuse its
      // tangent for the midpoint, recomputing the compact vortices there.
      sample(field, x, y, z, tmp)
      velocity(x, y, z)
      const a = x - v[0] * h * 0.5,
        b = y - v[1] * h * 0.5,
        c = z - v[2] * h * 0.5
      const n = 1 / Math.sqrt(a * a + b * b + c * c)
      if (!fast) sample(field, a * n, b * n, c * n, tmp)
      velocity(a * n, b * n, c * n)
      x -= v[0] * h
      y -= v[1] * h
      z -= v[2] * h
      const inv = 1 / Math.sqrt(x * x + y * y + z * z)
      x *= inv
      y *= inv
      z *= inv
    }
    const a = cs * x + sn * z,
      b = y,
      c = cs * z - sn * x
    const dye = (k) => noise.noise3d(a * k, b * k, c * k)
    const billow = dye(43)
    const plume = 0.65 * dye(12) + 0.4 * dye(28) + 0.22 * dye(60)
    const fine = 0.45 * dye(98) + 0.35 * dye(195) + 0.2 * dye(380)
    if (gas) {
      w.belt = mix(w.belt, clamp(0.47 + 0.34 * plume + 0.12 * fine + 0.12 * billow), polar)
      w.pigment = mix(w.pigment, clamp(0.48 + 0.31 * plume + 0.18 * fine), polar)
      w.detail = mix(w.detail, 0.69 * plume + 0.38 * fine + 0.23 * billow, polar)
    } else {
      w.detail = mix(w.detail, 0.49 * w.detail + 0.82 * plume + 0.55 * fine + 0.21 * billow, strength)
    }
  }
}
