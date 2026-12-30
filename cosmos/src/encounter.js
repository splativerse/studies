// A restricted encounter in kpc, Myr and solar masses. Each tracer feels its
// own center at full strength and the other center at the selected coupling.
import { stride } from '../../atlas/field.js'
import { random } from '../../atlas/paint.js'
export const initial = { gravity: 1, ratio: 0.46, peri: 12, passSpeed: 1.04, incline: 58, epoch: 105 }
export const start = -144,
  end = 192
const G = 4.4985e-12,
  primary = 1.35e11,
  soft = 5,
  dt = 2,
  interval = 12,
  kms = 977.792
const halfWidth = 50
export function diskRadius(ratio = 1) {
  return 17.5 * ratio ** 0.37
}
export function diskScale(ratio) {
  return diskRadius(ratio) / halfWidth
}
const factor = (x, y, z) => {
  const s = x * x + y * y + z * z + soft * soft
  return 1 / (s * Math.sqrt(s))
}
// Anchor the relative orbit at closest approach. The nominal escape speed
// always uses full gravity, so a control run starts at the same encounter speed.
export function orbit(settings) {
  const { ratio, gravity, peri, passSpeed } = { ...initial, ...settings }
  const mu = G * primary * (1 + ratio)
  const speed = passSpeed * Math.sqrt((2 * mu) / Math.hypot(peri, soft))
  const track = []
  for (const sign of [-1, 1]) {
    let x = peri,
      z = 0,
      u = 0,
      v = speed
    const h = sign * dt
    for (let t = 0; t >= start && t <= end; t += h) {
      track[(t - start) / dt] = [x, z, u, v]
      let jump = -h * 0.5 * mu * gravity * factor(x, 0, z)
      u += jump * x
      v += jump * z
      x += h * u
      z += h * v
      jump = -h * 0.5 * mu * gravity * factor(x, 0, z)
      u += jump * x
      v += jump * z
    }
  }
  return track
}
// Cubic Bézier segments use endpoint velocity as their handle direction.
// These basis weights multiply position, velocity, position, velocity.
export function weights(t) {
  const b = 1 - t
  return [b * b * (1 + 2 * t), interval * b * b * t, t * t * (3 - 2 * t), -interval * b * t * t]
}
// Materialize control points only when a field is exported. Capture these
// arrays by value so an older frame remains exportable after playback.
function motion(startMyr, lo, hi) {
  return {
    startMyr,
    endMyr: startMyr + interval,
    basis: 'cubic Bezier, four XYZ triples per row in field coordinates',
    get controls() {
      return Array.from({ length: lo.length / 6 }, (_, i) => {
        const row = new Array(12)
        for (let j = 0; j < 3; j++) {
          const k = 6 * i + j
          row[j] = lo[k] / halfWidth
          row[j + 3] = (lo[k] + (lo[k + 3] * interval) / 3) / halfWidth
          row[j + 6] = (hi[k] - (hi[k + 3] * interval) / 3) / halfWidth
          row[j + 9] = hi[k] / halfWidth
        }
        return row
      })
    },
  }
}
function transform(yaw, tilt) {
  const a = Math.cos(yaw),
    b = Math.sin(yaw),
    c = Math.cos(tilt),
    d = Math.sin(tilt)
  return ([x, y, z]) => [x * a - z * b, y * c + (x * b + z * a) * d, (x * b + z * a) * c - y * d]
}
export function encounter(field, settings) {
  const p = { ...initial, ...settings }
  const path = orbit(p),
    n = p.count,
    share = p.ratio / (1 + p.ratio)
  const rnd = random(p.seed + 817)
  const turns = [
    transform(rnd() * 6.28, (rnd() - 0.5) * 0.54),
    transform(rnd() * 6.28, (p.incline * Math.PI) / 180),
  ]
  const gm = [G * primary, G * primary * p.ratio]
  const origin = new Float64Array(n * 6)
  const host = new Uint8Array(n)
  const radius = [diskRadius(), diskRadius(p.ratio)]
  // Launch a circular orbit in each disk's local plane, then tilt the
  // complete disk. Tangential directions in the halo are randomized.
  for (const population of field.populations) {
    for (let k = 0; k < population.count; k++) {
      const i = population.start + k,
        h = (host[i] = k % 2),
        j = i * stride,
        m = i * 6
      const a = field.rows
      const x = a[j] * halfWidth,
        y = a[j + 1] * halfWidth,
        z = a[j + 2] * halfWidth
      const r = Math.hypot(x, y, z),
        plane = Math.hypot(x, z) || 1
      const speed = r * Math.sqrt(gm[h] * factor(x, y, z))
      let vx = -z / plane,
        vy = 0,
        vz = x / plane
      if (['halo', 'bulge', 'globular'].includes(population.key)) {
        const angle = tangentAngle(k, p.seed)
        const b = Math.sin(angle) / (r || 1),
          c = Math.cos(angle)
        vx = vx * c - ((x * y) / plane) * b
        vy = plane * b
        vz = vz * c - ((z * y) / plane) * b
      }
      const pos = turns[h]([x, y, z])
      const vel = turns[h]([vx * speed, vy * speed, vz * speed])
      const f = h ? 1 - share : -share
      const [cx, cz, ux, uz] = path[0]
      origin.set([pos[0] + f * cx, pos[1], pos[2] + f * cz, vel[0] + f * ux, vel[1], vel[2] + f * uz], m)
      const native = field.nativeShapes
      native.set(turns[h](native.subarray(5 * i + 1, 5 * i + 4)), 5 * i + 1)
    }
  }
  // Velocity Verlet. The two moving potentials are shared by all tracers.
  // Only the adjacent interval is kept. Rewinding restarts from identical data.
  function advance(previous, step) {
    const state = previous.slice()
    for (let k = step; k <= step + interval / dt; k++) {
      const [dx, dz] = path[k]
      const ax = -share * dx,
        az = -share * dz,
        bx = ax + dx,
        bz = az + dz
      const kick = k === step || k === step + interval / dt ? dt / 2 : dt
      for (let i = 0, j = 0; i < n; i++, j += 6) {
        const x = state[j],
          y = state[j + 1],
          z = state[j + 2]
        const fa = gm[0] * (host[i] ? p.gravity : 1) * factor(ax - x, y, az - z)
        const fb = gm[1] * (host[i] ? 1 : p.gravity) * factor(bx - x, y, bz - z)
        state[j + 3] += kick * ((ax - x) * fa + (bx - x) * fb)
        state[j + 4] -= kick * y * (fa + fb)
        state[j + 5] += kick * ((az - z) * fa + (bz - z) * fb)
        if (k < step + interval / dt) {
          state[j] += dt * state[j + 3]
          state[j + 1] += dt * state[j + 4]
          state[j + 2] += dt * state[j + 5]
        }
      }
    }
    return state
  }
  let time = start,
    lo = origin,
    hi
  return function snapshot(epoch) {
    if (!Number.isFinite(epoch) || epoch < start || epoch > end) throw Error('Encounter time out of range')
    if (epoch < time) {
      time = start
      lo = origin
      hi = null
    }
    while (!hi || (epoch >= time + interval && time + interval < end)) {
      if (hi) {
        lo = hi
        time += interval
      }
      hi = advance(lo, (time - start) / dt)
    }
    const t = (epoch - time) / interval
    const [a, b, c, d] = weights(t)
    // Derivative of the same cubic, in kpc per Myr.
    const v1 = (6 * t * (1 - t)) / interval,
      v2 = (1 - t) * (1 - 3 * t),
      v3 = t * (3 * t - 2)
    const velocity = (l, r, j, offset) => v1 * (r[j] - l[j]) + v2 * l[j + offset] + v3 * r[j + offset]
    const left = path[(time - start) / dt],
      right = path[(time + interval - start) / dt]
    const center = (k) => a * left[k] + b * left[k + 2] + c * right[k] + d * right[k + 2]
    const x = center(0),
      z = center(1)
    const du = velocity(left, right, 0, 2),
      dv = velocity(left, right, 1, 2)
    const centers = [-share, 1 - share].map((f) => [f * x, 0, f * z])
    const rows = field.rows.slice(),
      nativeShapes = field.nativeShapes.slice()
    const extended = [0, 0],
      outer = [0, 0]
    for (const population of field.populations) {
      for (let i = population.start; i < population.start + population.count; i++) {
        const j = stride * i,
          m = i * 6,
          h = host[i]
        for (let k = 0; k < 3; k++) {
          const l = m + k
          rows[j + k] = (a * lo[l] + b * lo[l + 3] + c * hi[l] + d * hi[l + 3]) / halfWidth
        }
        const tail = population.key === 'tails'
        const r = Math.hypot(
          rows[j] * halfWidth - centers[h][0],
          rows[j + 1] * halfWidth,
          rows[j + 2] * halfWidth - centers[h][2],
        )
        if (tail) {
          outer[h]++
          if (r > radius[h] * 1.25) extended[h]++
        }
        // Follow each trajectory tangent in its parent's rest frame.
        const offset = 5 * i
        let ux = nativeShapes[offset + 1],
          uy = nativeShapes[offset + 2],
          uz = nativeShapes[offset + 3]
        let aspect = nativeShapes[offset + 4]
        if (aspect > 1.001) {
          const f = h ? 1 - share : -share
          const vx = velocity(lo, hi, m, 3) - f * du
          const vy = velocity(lo, hi, m + 1, 3)
          const vz = velocity(lo, hi, m + 2, 3) - f * dv
          const length = Math.hypot(vx, vy, vz)
          if (length > 1e-9) {
            ux = vx / length
            uy = vy / length
            uz = vz / length
          }
          aspect *= Math.max(1, Math.min(1.65, r / radius[h]))
        }
        nativeShapes.set([ux, uy, uz, aspect], offset + 1)
        const v = field.rows[j + 3] + field.rows[j + 6] + field.rows[j + 8]
        const w = v / (2 + field.nativeShapes[offset + 4] ** 2),
          e = w * (aspect ** 2 - 1)
        rows.set(
          [w + e * ux * ux, e * ux * uy, e * ux * uz, w + e * uy * uy, e * uy * uz, w + e * uz * uz],
          j + 3,
        )
      }
    }
    const passage = {
      epochMyr: epoch,
      gravity: p.gravity,
      massSolar: [primary, primary * p.ratio],
      diskRadiiKpc: radius,
      centersKpc: centers,
      separationKpc: Math.hypot(x, z),
      closestKpc: p.peri,
      passSpeedKms: path[-start / dt][3] * kms,
      softeningKpc: soft,
      inclinationDeg: p.incline,
      outerBeyond125: extended.map((m, i) => m / outer[i]),
      hostByPopulation: 'alternating primary then companion, starting at each population offset',
    }
    return { ...field, rows, nativeShapes, passage, motion: motion(time, lo, hi) }
  }
}

function tangentAngle(index, seed) {
  return index * 2.39996323 + seed * 0.001
}
