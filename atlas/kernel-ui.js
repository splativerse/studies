import { visible } from './foreground.js'
import { couplingDefaults, types, compose } from './coupling.js'
import { defaults, bake, size, pieces, point } from './bezier.js'
import { sweepRenderer } from './sweep-renderer.js'
import { $ } from './ui.js'
import { stride } from './field.js'

let shown, indices, materials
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
    end = start + (part?.count ?? field.rows.length / stride)
  const rows = field.rows.subarray(start * stride, end * stride)
  const sweeps = field.sweeps.subarray(start * size, end * size)
  const links = field.links.subarray(start * 4, end * 4)
  $('coupling').value = p.coupling
  const classic = p.kernel === 'classic'
  shown = sweeps
  materials = rows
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
  $('count').textContent =
    (end - start).toLocaleString('en-US') + ' sources' + (field.background ? ' + 880 behind' : '')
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
    const inView = (pos, depth) =>
      (p.slice >= 1.99 || Math.abs(depth) <= p.slice) &&
      visible(...pos, depth, materials[(j / size) * stride + 13], p.bodyRadius)
    ctx.beginPath()
    let active = false
    ctx.strokeStyle = 'rgba(87,249,215,.85)'
    for (let k = 0; k <= 18; k++) {
      const pos = point(q, k / 18),
        [x, y, depth] = project(pos)
      if (!inView(pos, depth)) {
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
      const pos = point(q, t),
        [x, y, depth] = project(pos)
      if (inView(pos, depth)) ctx.fillRect(x - 1.2, y - 1.2, 2.4, 2.4)
    }
  }
}

export const limits = {
  mix: [0, 1, 0.01],
  gradient: [-1, 1, 0.05],
  bend: [0, 2, 0.05],
  reach: [0.35, 1.8, 0.05],
}
export function installPanel() {
  $('kernelPanel').innerHTML = `            <h3>Gaussian shape</h3>
            <div class="row read" id="kernels" role="group" aria-label="Gaussian shape">
              <button value="bezier">Bézier</button
              ><button value="trace" title="Show a sample of the centerlines">Trace</button
              ><button value="classic">Ellipsoid</button>
            </div>
            <span class="mono" id="kernelCount"></span>
            <div id="curveControls">
              <label class="pair read"
                >Coupling<select id="coupling">
                  <option value="structure">By structure</option>
                  <option value="independent">Independent</option>
                  <option value="sheath">Diffuse sheath</option>
                  <option value="knots">Embedded knots</option>
                </select></label
              >
            </div>
            <p id="kernelNote" class="summary"></p>
`
}

export const kernelDefaults = { ...defaults, ...couplingDefaults }
export function validateKernels(p) {
  if (!types.includes(p.coupling) || !['classic', 'bezier', 'trace'].includes(p.kernel))
    throw Error('Invalid kernel')
  for (const [k, [min, max]] of Object.entries(limits))
    if (!Number.isFinite(p[k]) || p[k] < min || p[k] > max) throw Error('Invalid ' + k)
}
export const kernelView = {
  limits,
  defaults: () => kernelDefaults,
  validate: validateKernels,
  extension: sweepRenderer,
  prepare: compose,
  bake: (field, p) => (p?.kernel === 'classic' ? field : bake(p ? compose(field) : field)),
  project: trace,
  init(control, settings, refresh, redraw, regenerate) {
    installPanel()
    initKernels(control, settings, regenerate)
  },
  filter: showKernels,
}
