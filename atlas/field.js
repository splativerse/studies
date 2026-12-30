import { random } from './paint.js'

// A row contains geometry, integrated weight, intrinsic RGB, component,
// then four incident fluxes and four optical depths to embedded sources.
export const stride = 22
export const schema = [
  'x',
  'y',
  'z',
  'xx',
  'xy',
  'xz',
  'yy',
  'yz',
  'zz',
  'weight',
  'red',
  'green',
  'blue',
  'component',
  'flux0',
  'flux1',
  'flux2',
  'flux3',
  'tau0',
  'tau1',
  'tau2',
  'tau3',
]
export const types = ['medium', 'tracer', 'emitter', 'extinction']
export const tau = 2 * Math.PI
export const norm = (a) => Math.hypot(...a)
export const add = (a, b, s = 1) => a.map((x, i) => x + b[i] * s)
export const scale = (a, s) => a.map((x) => x * s)
export const unit = (a) => scale(a, 1 / (norm(a) || 1))
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = ([x, y, z], [a, b, c]) => [y * c - z * b, z * a - x * c, x * b - y * a]
export function cloud(seed) {
  const rand = random(seed),
    normal = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(tau * rand())
  const scatter = (w = 1) => [normal() * w, normal() * w, normal() * w]
  const ball = () => unit(scatter())
  const data = [],
    lights = [],
    shadows = []
  function put(pos, width, weight, rgb, axis = [1, 0, 0], aspect = 1, type = 0) {
    const [x, y, z] = unit(axis),
      v = width * width,
      k = v * (aspect * aspect - 1)
    data.push(
      ...pos,
      v + k * x * x,
      k * x * y,
      k * x * z,
      v + k * y * y,
      k * y * z,
      v + k * z * z,
      weight,
      ...rgb,
      type,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
    )
  }
  function light(pos, color, power, radius = 0.028) {
    if (lights.length >= 4) throw Error('Four embedded emitters per scene')
    if (data.length !== lights.length * stride * 3) throw Error('Emitter rows must precede the medium')
    lights.push({ pos, color, power, radius, firstRow: data.length / stride, rowCount: 3 })
    for (const [w, a] of [
      [0.003, 0.0003],
      [0.018, 0.0012],
      [0.055, 0.0022],
    ])
      put(pos, w, power * a, color, [1, 0, 0], 1, 2)
  }
  return {
    rand,
    normal,
    scatter,
    ball,
    put,
    light,
    shadows,
    finish() {
      const rows = new Float32Array(data)
      for (let j = 0; j < rows.length; j += stride) {
        if (rows[j + 13] !== 0) continue
        const x = [rows[j], rows[j + 1], rows[j + 2]]
        lights.forEach(({ pos, power, radius }, i) => {
          const delta = add(x, pos, -1),
            distance = norm(delta),
            dir = unit(delta)
          rows[j + 14 + i] = power / (4 * Math.PI * (distance ** 2 + radius ** 2))
          let depth = 0
          for (const lobe of shadows) depth += integral(pos, dir, distance, lobe)
          rows[j + 18 + i] = depth
        })
      }
      return { rows, lights, shadows }
    },
  }
}
function erf(x) {
  const a = Math.abs(x),
    t = 1 / (1 + 0.3275911 * a)
  return (
    Math.sign(x) *
    (1 -
      ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
        t *
        Math.exp(-a * a))
  )
}
// Integral of a normalized isotropic Gaussian over a finite line.
export function integral(start, dir, length, { pos, sigma, weight }) {
  const x = pos[0] - start[0],
    y = pos[1] - start[1],
    z = pos[2] - start[2]
  const t = x * dir[0] + y * dir[1] + z * dir[2],
    v = sigma * sigma
  const b = Math.max(0, x * x + y * y + z * z - t * t)
  if (b > 32 * v || t < -6 * sigma || t > length + 6 * sigma) return 0
  const w = Math.SQRT2 * sigma
  return (weight / (4 * Math.PI * v)) * Math.exp((-0.5 * b) / v) * (erf((length - t) / w) + erf(t / w))
}
export function illuminate(field, j, p) {
  const a = field.rows,
    kind = a[j + 13]
  const c =
    kind === 2
      ? p.solo && Math.floor(j / (3 * stride)) + 1 !== p.solo
        ? 0
        : p.power
      : kind === 1 || !field.lights.length
        ? 1
        : 0.085
  const rgb = [a[j + 10] * c, a[j + 11] * c, a[j + 12] * c]
  if (kind === 0)
    field.lights.forEach(({ color }, i) => {
      if (p.solo && i + 1 !== p.solo) return
      const I = p.power * a[j + 14 + i] * Math.exp(-p.opacity * a[j + 18 + i])
      for (let k = 0; k < 3; k++) rgb[k] += a[j + 10 + k] * I * color[k]
    })
  return rgb
}
