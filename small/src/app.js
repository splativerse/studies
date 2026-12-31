import { $, button, facts, fmt, save, setup } from '../../atlas/ui.js'
import { random } from '../../atlas/paint.js'
import { schema, stride } from '../../atlas/field.js'
import {
  radialBins,
  sectorCount,
  examples,
  layoutAt,
  profile,
  ringField,
  stock,
  orbit,
  periodHours,
} from './model.js'
import { configurations, varyBands, ringFrame } from './bands.js'
import { drawRings } from './rings.js'
import { reliefDefaults, varyShape } from './shape.js'
import { drawBody } from './body.js'

const ringControls = {
  'Orbit and view': {
    hours: ['Elapsed time', 0, 180, 0.05, ' h'],
    opening: ['Camera latitude', -90, 90, 1, '°'],
    inclination: ['Ring inclination', 0, 180, 1, '°'],
    node: ['Node longitude', 0, 360, 1, '°'],
    inner: ['Inner radius', 1.05, 5, 0.01, ' R'],
    width: ['Band width', 0.02, 6, 0.01, ' R'],
    thickness: ['Vertical σ', 0.00005, 0.3, 0.00005, ' R'],
    gap: ['Main gap fraction', 0, 0.26, 0.01],
    depth: ['Initial depth scale', 0, 3, 0.01],
    contrast: ['Arc contrast', 0, 1, 0.01],
  },
  'Debris supply': {
    density: ['Host density', 0.4, 6, 0.01, ' g/cm³'],
    grain: ['Grain density', 0.5, 4, 0.01, ' g/cm³'],
    age: ['Age', 0, 500, 1, ' Myr'],
    life: ['Decay time', 1, 300, 1, ' Myr'],
    feed: ['Steady feed', 0, 0.25, 0.001, ' / Myr'],
  },
}
const iceControls = {
  ...ringControls,
  'Orbit and view': {
    ...ringControls['Orbit and view'],
    width: ['Total width', 0.02, 6, 0.01, ' R'],
    gap: ['Gap fraction', 0.08, 0.85, 0.01],
    bandCount: ['Band count', 1, 20, 1],
    moonCount: ['Gap moons', 0, 19, 1],
  },
}
const bodyControls = {
  Figure: {
    km: ['Length', 0.001, 1000, 0.001, ' km'],
    spin: ['Rotation', 0, 360, 1, '°'],
    elongation: ['Axial ratio', 1, 9, 0.01],
    waist: ['Neck depth', 0, 0.75, 0.01],
    tilt: ['View tilt', -90, 90, 1, '°'],
    rubble: ['Rubble clumps', 0, 1, 0.01],
  },
  'Ridges and impacts': {
    ridge: ['Ridge height', 0, 1, 0.01],
    ridgeAngle: ['Ridge angle', -90, 90, 1, '°'],
    impacts: ['Impact count', 0, 220, 1],
    basin: ['Basin / breadth', 0.12, 0.75, 0.01],
    wear: ['Crater wear', 0, 1, 0.01],
    rough: ['Roughness', 0, 1, 0.01],
  },
  Material: {
    carbon: ['Carbon', 0, 1, 0.01],
    metal: ['Metal', 0, 1, 0.01],
    ice: ['Exposed ice', 0, 1, 0.01],
  },
  'Solar orbit': {
    q: ['Perihelion', 0.1, 10, 0.01, ' AU'],
    e: ['Eccentricity', 0, 2, 0.0001],
    position: ['Position', -100, 100, 0.01, ' %'],
  },
}
for (const label of configurations) $('configuration').add(new Option(label))
let name, p, reference
const ctx = $('sky').getContext('2d', { willReadFrequently: true })
const seed = () => Number($('seed').value)
const read = () => ({
  seed: seed(),
  name,
  p,
  reference,
  vary: $('vary').checked,
  varyBands: $('varyBands').checked,
  configuration: $('configuration').value,
})
const buttons = new Map()
for (const title of Object.keys(examples)) {
  const b = button(title, () => selectPreset(title))
  buttons.set(title, b)
  $('cases').append(b)
}

function selectPreset(title) {
  const base = examples[title]
  if (title === 'Ice bands' && $('varyBands').checked)
    return select(title, { ...base, ...varyBands(seed(), $('configuration').value) })
  select(title, $('vary').checked && !('width' in base) ? { ...base, ...varyShape(seed(), base) } : base)
}
function select(title, values, thin = false) {
  if (!buttons.has(title) || typeof thin !== 'boolean') throw Error()
  const ring = 'width' in examples[title],
    groups = !ring
      ? bodyControls
      : title === 'Ice bands' && values.bandCount !== undefined
        ? iceControls
        : ringControls
  // Early version 1 recipes predate the terrain and tilt controls.
  values = ring ? { inclination: 0, node: 0, ...values } : { ...reliefDefaults, tilt: 0, ...values }
  const next = {}
  for (const fields of Object.values(groups)) {
    for (const [key, [, min, max]] of Object.entries(fields)) {
      const v = values[key]
      if (
        (['impacts', 'bandCount', 'moonCount'].includes(key) && !Number.isInteger(v)) ||
        !Number.isFinite(v) ||
        v < min ||
        v > max
      )
        throw Error()
      next[key] = v
    }
  }
  if (next.moonCount >= next.bandCount) throw Error()
  name = title
  p = next
  reference = ring && thin
  $('kind').textContent = ring ? 'Orbital debris' : 'Small body'
  $('title').textContent = title
  $('controls').textContent = ring ? 'Ring system' : 'Body and orbit'
  $('profile').hidden = !ring
  $('varyLabel').hidden = ring
  $('families').hidden = $('bandsLabel').hidden = name !== 'Ice bands'
  $('topic').textContent =
    name === 'Ice bands'
      ? 'Drag to advance time. Inclination tilts the ring away from the equator. Node longitude turns the tilt around the spin axis. R is the host radius.'
      : ring
        ? 'Drag the view to advance orbital time. R is the host radius. Feed adds fresh material to an initial stock of one.'
        : 'Drag to rotate. Tilt to 90° to look along the long axis. Increase Rubble clumps to build up overlapping lobes.'
  for (const [label, b] of buttons) b.setAttribute('aria-pressed', label === name)
  const settings = $('settings')
  settings.replaceChildren()
  for (const [heading, fields] of Object.entries(groups)) {
    const header = document.createElement('h3')
    header.textContent = heading
    settings.append(header)
    for (const [key, [label, min, max, step, unit = '']] of Object.entries(fields)) {
      const wrap = document.createElement('label'),
        input = document.createElement('input'),
        out = document.createElement('output')
      wrap.className = 'control'
      const log = key === 'km' || key === 'thickness'
      Object.assign(input, {
        id: key,
        type: 'range',
        min: log ? Math.log10(min) : min,
        max: log ? Math.log10(max) : max,
        step: log ? 'any' : step,
        value: log ? Math.log10(p[key]) : p[key],
      })
      const display = () => (out.textContent = (key === 'e' ? p[key] : fmt(p[key])) + unit)
      input.oninput = () => {
        p[key] = log ? Math.min(max, Math.max(min, 10 ** Number(input.value))) : Number(input.value)
        display()
        if (key === 'bandCount') syncGaps()
        update()
      }
      display()
      wrap.append(out, label, input)
      settings.append(wrap)
    }
  }
  if (p.bandCount) syncGaps()
  update()
}

function syncGaps() {
  const moons = $('moonCount')
  const gaps = p.bandCount - 1
  moons.max = gaps
  moons.disabled = $('gap').disabled = !gaps
  if (p.moonCount > gaps) {
    moons.value = gaps
    moons.oninput()
  }
}

function plot(bands, layout) {
  const g = $('chart').getContext('2d'),
    peak = Math.max(1, ...bands.map((b) => b.depth))
  g.clearRect(0, 0, 1000, 80)
  g.fillStyle = getComputedStyle($('kind')).color
  for (const [i, b] of bands.entries())
    g.fillRect((i * 1000) / bands.length, 80, 1000 / bands.length, (-78 * b.depth) / peak)
  $('moons').hidden = !layout
  if (layout) {
    for (const moon of layout.moons) {
      g.beginPath()
      g.arc(((moon.r - p.inner) * 1000) / p.width, 68, 5.5, 0, 2 * Math.PI)
      g.fill()
    }
    $('moons').textContent = layout.moons.length
      ? 'Gap moons · ' +
        layout.moons.map((m) => fmt(m.r) + ' R (' + fmt(m.period) + ' h)').join(' · ') +
        '. Circles mark visible moons.'
      : 'No local moons in this layout.'
  }
  $('bounds').textContent =
    fmt(p.inner) +
    ' – ' +
    fmt(p.inner + p.width) +
    ' R  ·  peak ' +
    fmt(Math.max(...bands.map((b) => b.depth)))
}
let pending
function update() {
  cancelAnimationFrame(pending)
  pending = requestAnimationFrame(render)
}
function render() {
  const rand = random(42)
  ctx.fillStyle = '#050912'
  ctx.fillRect(0, 0, 1080, 608)
  for (let i = 0; i < 1200; i++) {
    const r = rand() ** 6 * 1.6 + 0.45
    ctx.fillStyle = 'rgba(193,217,255,' + (rand() * 0.42 + 0.06) + ')'
    ctx.fillRect(rand() * 1080, rand() * 608, r, r)
  }
  if ('width' in p) {
    const layout = layoutAt(p, seed()),
      bands = profile(p, seed(), radialBins, layout),
      state = stock(p)
    const rows = ringField(p, bands)
    drawRings(ctx, seed(), p, bands, rows, reference, layout?.moons)
    plot(bands, layout)
    $('flat').setAttribute('aria-pressed', reference)
    $('splats').setAttribute('aria-pressed', !reference)
    facts('readings', {
      'Inner period': fmt(periodHours(p.inner, p.density)) + ' h',
      'Outer period': fmt(periodHours(p.inner + p.width, p.density)) + ' h',
      'Fluid Roche limit': fmt(state.limit) + ' R',
      'Debris stock': fmt(state.stock) + ' × initial',
    })
    $('caption').textContent =
      (reference
        ? 'Thin disk samples the profile at the ring plane. Vertical spread is ignored.'
        : 'The field uses ' +
          (rows.length / stride).toLocaleString('en-US') +
          ' Gaussian splats. Each follows its own circular orbit.') +
      (p.inner + p.width > state.limit ? ' Some material extends beyond the fluid Roche estimate.' : '')
  } else {
    const o = orbit(p)
    drawBody(ctx, seed(), p, o.activity)
    facts('readings', {
      Trajectory: o.path,
      'Solar distance': fmt(o.distance) + ' AU',
      'Solar heating': fmt(o.kelvin) + ' K',
      'Activity proxy': fmt(100 * o.activity) + '%',
    })
    $('caption').textContent =
      (name === 'Visitor'
        ? 'An illustrative shape inspired by 1I/ʻOumuamua. '
        : name === 'Oort cloud'
          ? 'The starting orbit is a long-period comet candidate. '
          : '') +
      'The view fits the body. Its nominal length is ' +
      fmt(p.km * 1000) +
      ' m. Solar heating drives a simple ice and dust tail.'
  }
  ctx.canvas.dataset.rendered = name
}
$('flat').onclick = () => {
  reference = true
  update()
}
$('splats').onclick = () => {
  reference = false
  update()
}
$('export').onclick = () => {
  const layout = layoutAt(p, seed())
  save('ring-' + seed() + '.json', {
    ...read(),
    schema,
    stride,
    radialBins,
    sectors: sectorCount,
    units: 'primary radii',
    weight: 'integrated extinction in squared primary radii',
    frame: ringFrame(p),
    gaps: layout?.gaps,
    moons: layout?.moons,
    rows: Array.from(ringField(p, profile(p, seed(), radialBins, layout))),
  })
}
$('reset').onclick = () => {
  if (name === 'Ice bands') {
    $('varyBands').checked = false
    $('configuration').value = 'Mixed'
  } else if (!('width' in p)) $('vary').checked = false
  selectPreset(name)
}
ctx.canvas.onpointerdown = (e) => {
  ctx.canvas.setPointerCapture(e.pointerId)
  const key = 'width' in p ? 'hours' : 'spin',
    from = p[key]
  ctx.canvas.onpointermove = (move) => {
    if (!ctx.canvas.hasPointerCapture(e.pointerId)) return
    const input = $(key),
      max = Number(input.max)
    input.value = (from + (((max * (move.clientX - e.clientX)) / ctx.canvas.clientWidth) % max) + max) % max
    input.oninput()
  }
}
window.addEventListener('themechange', update)
setup(
  'small',
  read,
  (data) => {
    select(data.name, data.p, data.reference)
    $('vary').checked = data.vary === true
    $('varyBands').checked = data.varyBands === true
    $('configuration').value = configurations.includes(data.configuration) ? data.configuration : 'Mixed'
  },
  update,
)
function applyVariation() {
  if (name === 'Ice bands' && $('varyBands').checked)
    select(name, { ...p, ...varyBands(seed(), $('configuration').value) }, reference)
  if ($('vary').checked && !('width' in p)) select(name, { ...p, ...varyShape(seed(), examples[name]) })
}
$('vary').onchange = applyVariation
$('configuration').onchange = () => {
  $('varyBands').checked = true
  applyVariation()
}
$('varyBands').onchange = applyVariation
$('roll').addEventListener('click', applyVariation)
$('seed').addEventListener('change', applyVariation)
selectPreset(
  new Map([
    ['#comet', 'Active comet'],
    ['#ridges', 'Ridged oblong'],
    ['#craters', 'Battered remnant'],
    ['#rubble', 'Loose aggregate'],
  ]).get(location.hash) ?? 'Ice bands',
)
