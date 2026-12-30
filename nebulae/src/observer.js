import { stride, tau } from '../../atlas/field.js'
import { continuum } from '../../atlas/spectral.js'
import { $, fmt, save } from '../../atlas/ui.js'
export const observerDefaults = { depthAt: 1.25, offsetAt: 0, zRadius: 1, zHeight: 0, zDust: 1, zG: 0.35 }
const limits = {
  depthAt: [-1.5, 1.5],
  offsetAt: [-1, 1],
  zRadius: [0.3, 3],
  zHeight: [-0.5, 0.5],
  zDust: [0, 5],
  zG: [0, 0.85],
}
export function validateObserver(p) {
  for (const [key, [min, max]] of Object.entries(limits)) {
    if (!Number.isFinite(p[key]) || p[key] < min || p[key] > max) throw Error('Invalid observer')
  }
}
function cdf(x) {
  const t = 1 / (1 + 0.2316419 * Math.abs(x))
  const q =
    0.39894228 *
    Math.exp(-0.5 * x * x) *
    t *
    (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))))
  return x >= 0 ? 1 - q : q
}
// Condition the depth distribution on the ray's two transverse coordinates.
// Uses the actual anisotropic field, including inclination, with no emitter rows.
export function column(field, p) {
  const a = field.rows,
    c = Math.cos(p.yaw),
    s = Math.sin(p.yaw),
    u = Math.cos(p.pitch),
    v = Math.sin(p.pitch)
  const right = [c, 0, s],
    up = [s * v, u, -c * v],
    depth = [-s * u, v, c * u]
  let total = 0,
    ahead = 0
  for (let i = 0; i < a.length; i += stride) {
    if (a[i + 13] === 2) continue
    const proj = (e) => a[i] * e[0] + a[i + 1] * e[1] + a[i + 2] * e[2]
    const cov = ([x, y, z], [l, m, n]) =>
      x * (a[i + 3] * l + a[i + 4] * m + a[i + 5] * n) +
      y * (a[i + 4] * l + a[i + 6] * m + a[i + 7] * n) +
      z * (a[i + 5] * l + a[i + 7] * m + a[i + 8] * n)
    const x = p.offsetAt - proj(right),
      y = -proj(up)
    const xx = cov(right, right),
      yy = cov(up, up)
    if (x * x > 36 * xx || y * y > 36 * yy) continue
    const xy = cov(right, up),
      det = xx * yy - xy * xy
    const l = (yy * x - xy * y) / det,
      m = (xx * y - xy * x) / det
    const w = (a[i + 9] * Math.exp(-0.5 * (x * l + y * m))) / (tau * Math.sqrt(det))
    const dx = cov(depth, right),
      dy = cov(depth, up)
    const mean = proj(depth) + dx * l + dy * m
    const variance = cov(depth, depth) - (dx * dx * yy - 2 * dx * dy * xy + dy * dy * xx) / det
    total += w
    ahead += w * cdf((p.depthAt - mean) / Math.sqrt(Math.max(1e-18, variance)))
  }
  return { total, ahead, fraction: total ? ahead / total : 0 }
}
// Longitudes are measured from the Sun's projected direction. Observer at
// (R,h,0) AU. The dust is optically thin with single HG scattering.
export function zodiacal(p, longitude, latitude) {
  const dx = -Math.cos(longitude) * Math.cos(latitude),
    dy = Math.sin(latitude)
  const b = p.zRadius * dx + p.zHeight * dy,
    r2 = p.zRadius ** 2 + p.zHeight ** 2
  const far = -b + Math.sqrt(b * b + 5.2 ** 2 - r2)
  const g = p.zG,
    step = far / 96
  let light = 0
  for (let j = 0; j < 96; j++) {
    const d = (j + 0.5) * step,
      r = Math.sqrt(r2 + 2 * d * b + d * d)
    if (r < 0.09) continue
    const mu = -(d + b) / r
    const phase = (1 - g * g) / (1 + g * g - 2 * g * mu) ** 1.5
    light += r ** -3.34 * Math.exp(-Math.abs(p.zHeight + dy * d) / (0.14 * r)) * phase
  }
  return light * step * p.zDust * continuum(p.nm, 5772)
}
export function observer() {
  let field, p, key
  const canvas = $('zSky'),
    ctx = canvas.getContext('2d')
  function paint() {
    const report = column(field, p)
    $('through').textContent =
      report.total > 1e-8
        ? fmt(report.fraction * 100) +
          '% of column ahead · ' +
          fmt(report.ahead) +
          ' of ' +
          fmt(report.total) +
          ' relative units'
        : 'Negligible material along this ray'
    for (const id in limits) {
      $(id).value = p[id]
      $(id + 'Read').value = fmt(p[id])
    }
    const sig = [p.zRadius, p.zHeight, p.zDust, p.zG, p.nm].join('/')
    if (key === sig || !$('zodi').open) return
    key = sig
    const w = canvas.width,
      h = canvas.height,
      image = ctx.createImageData(w, h)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const a = zodiacal(p, ((x + 0.5) / w - 0.5) * tau, (0.5 - (y + 0.5) / h) * Math.PI)
        const t = 1 - Math.exp(-0.44 * Math.sqrt(a))
        image.data.set([6 + 244 * t, 11 + 219 * t, 23 + 177 * t, 255], 4 * (x + y * w))
      }
    ctx.putImageData(image, 0, 0)
    $('elongations').textContent =
      p.nm +
      ' nm · Relative brightness at ' +
      [30, 90, 180].map((d) => d + '° ' + fmt(zodiacal(p, (d * Math.PI) / 180, 0))).join(' · ')
  }
  for (const id in limits)
    $(id).oninput = () => {
      p[id] = +$(id).value
      paint()
    }
  $('zodi').ontoggle = () => {
    if (p) paint()
  }
  $('saveProbe').onclick = () =>
    save('observer-' + p.seed + '.json', {
      settings: p,
      column: column(field, p),
      zodiacalPlane: Array.from({ length: 181 }, (_, i) => [i, zodiacal(p, (i * Math.PI) / 180, 0)]),
    })
  return (data, settings) => {
    field = data
    p = settings
    paint()
  }
}
