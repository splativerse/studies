import { scaleGuide } from '../scale.js'
import { $, save, fmt } from './ui.js'
import { renderer } from './gaussian.js'
import { softwareRenderer } from './software.js'
import { packet, ply } from './export.js'
import { compose } from './coupling.js'
import { bake } from './bezier.js'
import {
  initKernels,
  installPanel,
  kernelDefaults,
  limits,
  validateKernels,
  showKernels,
  trace,
  kernelView,
} from './kernel-ui.js'

const initial = {
  ...kernelDefaults,
  outer: true,
  opaque: true,
  count: 8000,
  yaw: 0,
  pitch: 0.36,
  zoom: 1,
  exposure: 1,
}
export function settings(value) {
  const result = { ...initial }
  if (value === undefined) return result
  validateKernels(value)
  if (
    typeof value.opaque !== 'boolean' ||
    typeof value.outer !== 'boolean' ||
    ![2000, 8000, 24000].includes(value.count) ||
    !Number.isFinite(value.yaw) ||
    !Number.isFinite(value.pitch) ||
    !(Number.isFinite(value.zoom) && value.zoom >= 0.45 && value.zoom <= 6) ||
    !(Number.isFinite(value.exposure) && value.exposure >= 0.05 && value.exposure <= 5)
  )
    throw Error('Invalid field settings')
  for (const k of Object.keys(result)) result[k] = value[k]
  return result
}

// The material study and the 3D field share source parameters. Field
// generation stays dormant while the operator is inspecting the atlas.
export function bodyView(study, generate) {
  const el = $('splats')
  const star = study === 'astra'
  el.innerHTML = `
    <div class="pair"><h2>Gaussian field</h2><span id="objectName" class="mono"></span></div>
    <p class="intro">Drag to rotate. Clear Opaque body to see through the surface. Compare the same source weights on curves and ellipsoids. ${star ? 'Blue arcs mark the magnetic field geometry.' : 'The ring follows the debris experiment above.'}</p>
    <div class="grid">
      <div>
        <div class="field-stage">
          <canvas id="bodyCanvas" tabindex="0" aria-label="Gaussian field. Use arrows to rotate and plus or minus to zoom."></canvas>
          <canvas id="bodyCPU" hidden></canvas>
          <canvas id="traces" hidden aria-hidden="true"></canvas>
          <span id="fieldSize"></span><span id="count"></span>
        </div>
        <div class="row read">
          <button id="bodyReset">Reset view</button>
          <label><input type="checkbox" id="opaque"> Opaque body</label>
          <label><input type="checkbox" id="outer"> ${star ? 'Wind and magnetic loops' : 'Bound debris'}</label>
          <label>Surface sources <select id="bodyBudget"><option value="2000">2,000</option><option value="8000">8,000</option><option value="24000">24,000</option></select></label>
        </div>
        <div class="row read">
          <button id="bodyJSON" class="primary">Relightable field ↓</button>
          <button id="bodyPLY">Static PLY ↓</button>
        </div>
      </div>
      <div><div id="kernelPanel"></div><div id="fieldLens"></div></div>
    </div>`
  installPanel()
  let p = settings(),
    source,
    result,
    view,
    paint,
    active = false,
    frame = 0,
    dirty = true
  const canvas = $('bodyCanvas')
  const inputs = {}
  function control(box, k, title) {
    const label = document.createElement('label'),
      input = document.createElement('input'),
      out = document.createElement('output')
    const [min, max, step] = limits[k] ?? (k === 'zoom' ? [0.45, 6, 0.01] : [0.05, 5, 0.05])
    label.className = 'control'
    Object.assign(input, { type: 'range', min, max, step, id: k })
    input.oninput = () => {
      p[k] = +input.value
      refresh(box === 'curveControls')
    }
    inputs[k] = { input, out }
    label.append(out, title, input)
    $(box).append(label)
  }
  initKernels(
    control,
    () => p,
    () => refresh(true),
  )
  control('fieldLens', 'zoom', 'Zoom')
  control('fieldLens', 'exposure', 'Exposure')
  function sync() {
    $('opaque').checked = p.opaque
    $('outer').checked = p.outer
    $('bodyBudget').value = p.count
    for (const [k, { input, out }] of Object.entries(inputs)) {
      input.value = p[k]
      out.value = k === 'mix' ? Math.round(100 * p[k]) + '%' : fmt(p[k]) + '×'
    }
  }
  const params = () => ({
    ...p,
    id: study,
    seed: source.seed,
    slice: 2,
    mode: 0,
    solo: 0,
    power: 1,
    opacity: 1,
    backlight: 1,
  })
  function build() {
    if (!source || !dirty) return
    const q = params()
    result = generate(source, q)
    view = compose(showKernels(result.field, q))
    const [name] = result.entry
    $('objectName').textContent = name + ' · ' + result.description
    dirty = false
  }
  function draw() {
    frame = 0
    if (!active || !source) return
    if (!paint) {
      try {
        paint = renderer(canvas, kernelView.extension)
      } catch {
        $('bodyCPU').hidden = false
        const cpu = softwareRenderer($('bodyCPU'))
        paint = (field, q) => cpu(bake(field), q, 520)
      }
    }
    build()
    scaleGuide(canvas.parentElement, result.entry[1] / (0.98 * p.zoom), star ? 'km' : 'R', { short: true })
    const height = canvas.clientHeight / Math.min(canvas.clientWidth, canvas.clientHeight)
    $('fieldSize').textContent =
      fmt((result.entry[1] * height) / (0.98 * p.zoom)) + ' ' + result.entry[2] + ' vertically'
    sync()
    const q = { ...params(), bodyRadius: p.opaque ? result.radius : 0 }
    paint(view, q)
    trace(q)
  }
  function refresh(rebuild = false) {
    dirty ||= rebuild
    if (active && !frame) frame = requestAnimationFrame(draw)
  }
  new IntersectionObserver(
    ([entry]) => {
      active = entry.isIntersecting
      refresh()
    },
    { rootMargin: '120px' },
  ).observe(el)
  new ResizeObserver(() => refresh()).observe(canvas)
  $('opaque').onchange = (e) => {
    p.opaque = e.target.checked
    refresh()
  }
  $('outer').onchange = (e) => {
    p.outer = e.target.checked
    refresh(true)
  }
  $('bodyBudget').onchange = (e) => {
    p.count = +e.target.value
    refresh(true)
  }
  $('bodyReset').onclick = () => {
    Object.assign(p, { pitch: initial.pitch, yaw: 0, zoom: 1 })
    refresh()
  }
  const zoom = (f) => {
    p.zoom = Math.min(6, Math.max(0.45, p.zoom * f))
    refresh()
  }
  canvas.onwheel = (e) => {
    e.preventDefault()
    zoom(Math.exp(-e.deltaY * 0.001))
  }
  canvas.onpointerdown = (e) => canvas.setPointerCapture(e.pointerId)
  canvas.onpointermove = (e) => {
    if (canvas.hasPointerCapture(e.pointerId)) {
      p.yaw += e.movementX * 0.009
      p.pitch += e.movementY * 0.009
      refresh()
    }
  }
  canvas.onkeydown = (e) => {
    if (e.key === '+' || e.key === '=') zoom(1.1)
    if (e.key === '-') zoom(1 / 1.1)
    if (e.key.startsWith('Arrow')) {
      e.preventDefault()
      p.yaw += e.key === 'ArrowRight' ? 0.1 : e.key === 'ArrowLeft' ? -0.1 : 0
      p.pitch += e.key === 'ArrowUp' ? 0.1 : e.key === 'ArrowDown' ? -0.1 : 0
      refresh()
    }
  }
  $('bodyJSON').onclick = () => {
    build()
    const data = packet(result.field, { ...params(), source }, result.entry, study)
    data.surfaceRows = result.split
    data.bodyRadius = result.radius
    save(study + '-' + source.seed + '-field.json', data)
  }
  $('bodyPLY').onclick = () => {
    build()
    const a = document.createElement('a')
    a.download = study + '-' + source.seed + '.ply'
    a.href = URL.createObjectURL(new Blob([ply(bake(view), params())], { type: 'application/octet-stream' }))
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  }
  sync()
  return {
    update(next) {
      source = next
      refresh(true)
    },
    save: () => ({ ...p }),
    load(next) {
      p = next
      sync()
      refresh(true)
    },
  }
}
