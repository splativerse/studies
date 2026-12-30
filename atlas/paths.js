import { stride, unit, cross, dot, add } from './field.js'
import { factors } from './export.js'
import { size, controls, defaults } from './bezier.js'
import { link } from './coupling.js'

// A symmetric cubic approximation to a circular arc with the source
// at its midpoint. Blend with the tangent at zero bend. Limit angular
// span to avoid bridging the hole of an inner ring.
function arc(out, offset, pos, radial, tangent, radius, half, bend) {
  const theta = Math.min(0.82, half / radius)
  const c = Math.cos(theta),
    s = Math.sin(theta),
    handle = (4 / 3) * Math.tan(theta / 2)
  const end = radius * s,
    inner = radius * (s - handle * c)
  for (let j = 0; j < 4; j++) {
    const outer = j === 0 || j === 3
    const a = (j < 2 ? -1 : 1) * (outer ? end : inner)
    const b = radius * bend * (c - 1 + (outer ? 0 : handle * s))
    for (let k = 0; k < 3; k++) out[offset + 3 * j + k] = pos[k] + a * tangent[k] + b * radial[k]
  }
}

// The covariance supplies a local tangent. On rings the generator supplies
// the orbital plane explicitly. Compact objects never require a curve.
export function paths(field, p, guide) {
  const { bend, reach } = { ...defaults, ...p }
  const { rows } = field
  const sweeps = new Float32Array((rows.length / stride) * size)
  for (let j = 0, i = 0; j < rows.length; j += stride, i++) {
    if (rows[j + 13] === 2) continue
    const { v, k, axis } = factors(rows, j)
    const sigma = Math.sqrt(v)
    const pos = Array.from(rows.subarray(j, j + 3))
    const spec = guide(i, pos, sigma, axis, k)
    if (!spec) continue
    const start = i * size
    const half = reach * (spec.half ?? Math.sqrt(5 * k))
    if (!(half > 0)) continue
    sweeps[start] = sigma
    if (spec.radial) {
      const r = Math.hypot(...spec.radial)
      const normal = unit(spec.radial)
      const tangent = unit(spec.tangent ?? cross(normal, [0, 1, 0]))
      if (r < 1e-7 || !dot(tangent, tangent)) {
        sweeps[start] = 0
        continue
      }
      arc(sweeps, start + 1, pos, normal, tangent, r, half, bend)
    } else {
      const dir = spec.axis ?? axis
      const toward = add(spec.normal ?? pos, dir, -dot(dir, spec.normal ?? pos))
      const normal = unit(toward)
      const span = Math.min(half, 0.34)
      controls(pos, dir, normal, span, bend * span * (spec.bow ?? -0.23), spec.skew ?? 0, sweeps, start + 1)
    }
  }
  return link({ ...field, sweeps }, p)
}

// Jitter a Fibonacci lattice to avoid accidental holes in a thin shell.
export function direction(i, n, rand) {
  const polar = Math.acos(1 - (2 * (i + 0.5)) / n) + ((rand() - 0.5) * 2.5) / Math.sqrt(n)
  const y = Math.cos(polar),
    r = Math.sin(polar)
  const a = i * 2.399963229728653 + (2.5 * (rand() - 0.5)) / (r * Math.sqrt(n))
  return [r * Math.cos(a), y, r * Math.sin(a)]
}
