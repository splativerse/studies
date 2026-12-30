import { $ } from '../../atlas/ui.js'
import { size, pieces, point } from './bezier.js'
import { stride } from '../../atlas/field.js'

let shown, indices
export function initKernels(control, settings, regenerate) {
  $('coupling').onchange = () => {
    settings().coupling = $('coupling').value
    regenerate()
  }
  control('curveControls', 'mix', 'Curve share')
  control('curveControls', 'gradient', 'Weight gradient')
  control('curveControls', 'reach', 'Span')
  control('curveControls', 'bend', 'Bend')
  for (const button of $('kernels').querySelectorAll('button')) {
    button.onclick = () => {
      const p = settings()
      p.kernel = button.value
      regenerate()
    }
  }
}
export function showKernels(field, p, part) {
  const start = part?.start ?? 0,
    end = start + (part?.count ?? p.count)
  const rows = field.rows.subarray(start * stride, end * stride)
  const sweeps = field.sweeps.subarray(start * size, end * size)
  const links = field.links.subarray(start * 4, end * 4)
  $('coupling').value = p.coupling
  const classic = p.kernel === 'classic'
  shown = sweeps
  indices = []
  let total = 0,
    eligible = 0,
    ordinary = 0
  for (let j = 0; j < sweeps.length; j += size) {
    if (sweeps[j]) eligible++
    const share = links[(j / size) * 4]
    if (share > 0) {
      indices.push(j)
      total += pieces(sweeps, j)
    }
    if (share < 1) ordinary++
  }
  for (const b of $('kernels').querySelectorAll('button'))
    b.setAttribute('aria-pressed', p.kernel === b.value)
  const count = indices.length
  $('kernelCount').textContent = classic
    ? (end - start).toLocaleString('en-US') + ' ellipsoids'
    : count.toLocaleString('en-US') + ' curves · ' + ordinary.toLocaleString('en-US') + ' ellipsoids'
  $('kernelNote').textContent = classic
    ? 'One straight ellipsoid per source. Switch to Bézier to compare with the same seed.'
    : !eligible
      ? 'This population has only compact sources.'
      : !count
        ? 'All sources use ellipsoids at this share.'
        : (p.id === 'web' || p.id === 'walls'
            ? 'Shared cell boundaries guide the filaments and sheets. '
            : '') +
          'PLY expands this view’s ' +
          count.toLocaleString('en-US') +
          ' curved sources into ' +
          total.toLocaleString('en-US') +
          ' ordinary splats' +
          (part ? ' within the full export.' : '.')
  $('curveControls').hidden = classic || !eligible
  $('count').textContent = (end - start).toLocaleString('en-US') + ' sources'
  return { ...field, links, rows, sweeps: classic ? undefined : sweeps }
}
// Project selected centerlines with the same camera and depth slab as the
// field. Trace mode limits clutter without changing the actual draw budget.
export function trace(p) {
  const canvas = $('traces')
  canvas.hidden = p.kernel !== 'trace'
  if (canvas.hidden || !shown) return
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    dpr = Math.min(devicePixelRatio, 2)
  const ctx = canvas.getContext('2d')
  canvas.width = Math.round(w * dpr)
  canvas.height = Math.round(h * dpr)
  ctx.scale(dpr, dpr)
  const a = Math.cos(p.yaw),
    b = Math.sin(p.yaw),
    c = Math.cos(p.pitch),
    d = Math.sin(p.pitch)
  const scale = Math.min(w, h) * 0.49 * p.zoom
  const project = ([x, y, z]) => [
    w / 2 + scale * (x * a + z * b),
    h / 2 + scale * (-x * b * d - y * c + z * a * d),
    -b * c * x + d * y + a * c * z,
  ]
  const step = Math.max(1, Math.ceil(indices.length / 280))
  ctx.lineWidth = 1.1
  for (let i = 0; i < indices.length; i += step) {
    const j = indices[i]
    const q = shown.subarray(j, j + size)
    ctx.beginPath()
    let active = false
    ctx.strokeStyle = 'rgba(87,249,215,.85)'
    for (let k = 0; k <= 18; k++) {
      const [x, y, depth] = project(point(q, k / 18))
      if (p.slice < 1.99 && Math.abs(depth) > p.slice) {
        active = false
        continue
      }
      if (active) ctx.lineTo(x, y)
      else ctx.moveTo(x, y)
      active = true
    }
    ctx.stroke()
    ctx.fillStyle = '#ffb260'
    for (const t of [0, 1]) {
      const [x, y, depth] = project(point(q, t))
      if (p.slice >= 1.99 || Math.abs(depth) <= p.slice) ctx.fillRect(x - 1.2, y - 1.2, 2.4, 2.4)
    }
  }
}
