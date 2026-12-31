import { discFraction } from '../../atlas/paint.js'
import { scaleGuide } from '../../scale.js'
import { bodyView, settings as fieldSettings } from '../../atlas/body-view.js'
import { planetField } from './field.js'
import { preset, validateImpact } from './impact.js'
import { mixer, report } from './impact-ui.js'
import { rings, validateDisk } from './ring-ui.js'
import { interior } from './section-ui.js'
import '../../atlas/escape.js'
import { $, fmt, button, setup, graph, line, facts } from '../../atlas/ui.js'
import { axes, experiments, defaults, grid, classes, evolve, surface, bounds, thermal } from './model.js'
import { climates } from './climate.js'
import { scenarioTable } from './scenario-ui.js'
import { classEditor } from './class-ui.js'
import { blank, taxonomy, fromItem, specimen, validateWorld } from './classification.js'
import { request as draw } from './draw.js'
const unit = (k, v) => fmt(v) + ' ' + axes[k][1]
const age = (t) => (t < 1 ? fmt(t * 1000) + ' kyr' : t >= 1000 ? fmt(t / 1000) + ' Gyr' : fmt(t) + ' Myr')
const limits = {
  solids: [-16, 1.48, 0.01],
  growth: [0.1, 30, 0.1],
  clear: [0.1, 12, 0.1],
  cooling: [0.1, 10, 0.1],
  gas: [0, 3000, 1],
  ice: [0, 80, 0.1],
  flux: [-3, 3, 0.01],
  loss: [0, 100, 1],
  tidal: [0, 2200, 5],
  strength: [0.1, 2, 0.01],
  intrusion: [0, 100, 1],
}
const log = (k) => k === 'solids' || k === 'flux'
let spec,
  items,
  index,
  angle = 0,
  clock = null,
  tiles = [],
  lastPortrait = ''
const section = interior(inspect)
let cut = null
const splats = bodyView('orbis', planetField)
const disk = rings(splats.update)
const merge = mixer((changes) => {
  Object.assign(spec.mix, changes)
  update()
})
const impactMode = 'Impact remnants'
const classMode = 'Planet classes'
const showCases = scenarioTable(
  () => spec.specimen,
  (q) => {
    spec.specimen = q
    rebuild()
    $('classPanel').scrollIntoView({ block: 'start' })
  },
)
const editor = classEditor((q) => {
  spec.specimen = q
  update()
})
$('copyWorld').onclick = () => {
  const q = fromItem(items[index], +$('metal').value)
  const textureSeed = seed(index)
  stop()
  $('seed').value = textureSeed
  spec = { mode: classMode, specimen: q }
  index = 0
  rebuild()
  $('classPanel').scrollIntoView({ block: 'start' })
}
$('metal').oninput = () => update()
function stop() {
  if (clock && cut) lastPortrait = ''
  clearInterval(clock)
  clock = null
  $('play').textContent = '▶ Evolve'
}
function choose(mode, example = climates['Rock and sea']) {
  stop()
  if (mode === classMode) {
    spec = { mode, specimen: { ...blank, ...example } }
    angle = index = 0
    rebuild()
    return
  }
  if (mode === impactMode) {
    spec = { mode, mix: preset('Moon-forming analogue') }
    section.show(true)
    angle = index = 0
    rebuild()
    return
  }
  const [x, y, custom, range] = experiments[mode]
  spec = {
    mode,
    x,
    y,
    base: { ...defaults, ...custom },
    range,
    age: 4500,
    weak: false,
    lock: mode === 'Lid regimes' || mode === 'Ice shells',
  }
  index = Math.floor(axes[y][2].length / 2) * (range || axes[x][2]).length + (mode === 'Growth paths' ? 4 : 2)
  angle = 0
  rebuild()
}
for (const k of [classMode, impactMode, ...Object.keys(experiments)])
  $('experiments').append(button(k, () => choose(k)))
for (const [key, [name, suffix]] of Object.entries(axes)) {
  for (const id of ['x', 'y']) $(id).add(new Option(name + (suffix ? ' · ' + suffix : ''), key))
  const label = document.createElement('label'),
    slider = document.createElement('input'),
    out = document.createElement('output')
  const [min, max, step] = limits[key]
  label.className = 'control'
  label.id = 'row-' + key
  Object.assign(slider, { type: 'range', id: key, min, max, step })
  slider.oninput = () => {
    spec.base[key] = log(key) ? 10 ** +slider.value : +slider.value
    out.textContent = unit(key, spec.base[key])
    update()
  }
  label.append(out, name, slider)
  $('settings').append(label)
}
for (const id of ['x', 'y'])
  $(id).onchange = () => {
    const other = id === 'x' ? 'y' : 'x'
    if (spec[other] === $(id).value) spec[other] = spec[id]
    spec[id] = $(id).value
    spec.mode = ''
    spec.range = undefined
    index = 0
    rebuild()
  }
for (const [k, v] of Object.entries(classes))
  $('key').insertAdjacentHTML('beforeend', '<span><b>' + k + '</b> ' + v + '</span>')
function rebuild() {
  for (const tab of $('experiments').children) tab.setAttribute('aria-pressed', tab.textContent === spec.mode)
  const mixing = spec.mode === impactMode
  const editing = spec.mode === classMode
  $('whatif').hidden = $('classPanel').hidden = !editing
  if (editing) showCases()
  $('classSummary').hidden = editing
  editor.clear()
  if (editing) editor.fill(spec.specimen)
  $('mixPanel').hidden = !mixing
  $('population').hidden = $('massGraph').hidden = mixing || editing
  if (mixing || editing) return update()
  for (const id of ['x', 'y']) $(id).value = spec[id]
  for (const id of ['weak', 'lock']) $(id).checked = spec[id]
  for (const k in axes) {
    const row = $('row-' + k)
    row.style.display = k === spec.x || k === spec.y ? 'none' : ''
    $(k).value = log(k) ? Math.log10(spec.base[k]) : spec.base[k]
    row.querySelector('output').textContent = unit(k, spec.base[k])
  }
  const xs = spec.range || axes[spec.x][2],
    ys = axes[spec.y][2]
  const m = $('matrix')
  m.replaceChildren()
  m.style.setProperty('--cols', xs.length)
  const label = (v) => {
    const el = document.createElement('small')
    el.textContent = v
    m.append(el)
  }
  label('↓ / →')
  xs.forEach((x) => label(fmt(x)))
  tiles = []
  for (const y of ys) {
    label(fmt(y))
    for (const x of xs) {
      const i = tiles.length
      const b = button('', () => {
        index = i
        update()
        if (innerWidth < 970) $('inspect').scrollIntoView({ block: 'start' })
      })
      const canvas = document.createElement('canvas'),
        code = document.createTextNode(''),
        mass = document.createElement('span')
      b.append(canvas, code, mass)
      tiles.push({ canvas, code, mass, b })
      m.append(b)
    }
  }
  update()
}
function paintKey(i) {
  const { body: b, shell: s } = items[i]
  return [
    seed(i),
    s.kind,
    s.ratio >= 1,
    b.family,
    s.kind === 'gas' ? Math.round(Math.log10(1 + b.mass) * 8) : 0,
    b.fraction >= 0.7,
    s.kind === 'plume' ? Math.round(s.heat / 50) : 0,
    b.temp > 450,
    b.temp < 95,
    b.temp < 260,
    b.temp > 400,
    items[i].p.ice,
    JSON.stringify(items[i].inventory),
  ].join('|')
}
function seed(i) {
  return (+$('seed').value + (spec.lock ? 0 : Math.imul(i, 7919))) >>> 0
}
function update() {
  if (spec.mode === classMode) {
    items = [specimen(spec.specimen)]
    return inspect()
  }
  if (spec.mode === impactMode) {
    items = [merge(spec.mix, seed(0))]
    items[0].taxonomy = taxonomy(fromItem(items[0], +$('metal').value))
    return inspect()
  }
  items = grid(spec)
  $('age').value = Math.log10(spec.age)
  $('ageRead').textContent = age(spec.age)
  $('readout').textContent = items.length + ' histories'
  items.forEach(({ body: b, shell: s }, i) => {
    const tile = tiles[i],
      key = paintKey(i)
    items[i].taxonomy = taxonomy(fromItem(items[i], +$('metal').value))
    tile.b.setAttribute('aria-pressed', i === index)
    tile.code.nodeValue = b.code
    tile.mass.textContent = fmt(b.mass) + ' M⊕'
    tile.b.title =
      unit(spec.x, items[i].p[spec.x]) +
      ' / ' +
      unit(spec.y, items[i].p[spec.y]) +
      ' · ' +
      items[i].taxonomy.name +
      ' · ' +
      s.name +
      ' · ' +
      fmt(b.fraction * 100) +
      '% gas'
    if (tile.key === key) return
    tile.key = key
    draw(tile.canvas, 124, items[i], seed(i))
  })
  inspect()
}
function portrait(size = cut ? (clock ? 210 : 540) : 340) {
  draw($('portrait'), size, items[index], seed(index), angle, cut)
}
function inspect() {
  const { body: b, shell: s, p } = items[index]
  // Orbis predicts relative layer volumes, not an absolute radius.
  scaleGuide($('portrait').parentElement, 2 / (discFraction * (s.kind === 'clump' ? 0.83 : 1)), 'R')
  cut = section.refresh(items[index])
  disk.update(items[index], seed(index))
  const key = paintKey(index) + '|' + angle + (cut ? JSON.stringify(cut) : '')
  if (lastPortrait !== key) {
    portrait()
    lastPortrait = key
  }
  $('class').textContent = b.code
  $('shell').textContent = s.name
  if (spec.mode === classMode) return editor.refresh(items[index], seed(index))
  const t = items[index].taxonomy
  $('traits').textContent = t.name
  if (items[index].impact) return report(items[index])
  $('location').textContent = unit(spec.x, p[spec.x]) + ' / ' + unit(spec.y, p[spec.y])
  $('family').textContent = classes[b.family]
  facts('facts', {
    'Total mass': fmt(b.mass) + ' M⊕',
    'Solid inventory': fmt(b.core) + ' M⊕',
    'H/He fraction': fmt(100 * b.fraction) + '%',
    Equilibrium: fmt(b.temp) + ' K',
    'Disk clears': age(p.clear),
    Crossover: b.cross ? age(b.cross) : b.age < p.clear ? 'Pending' : 'None',
  })
  $('caption').textContent =
    (b.age < p.clear ? 'Disk present. ' : 'Disk dispersed. ') +
    (b.cross
      ? 'Gas reached parity with solids at ' + age(b.cross) + '. '
      : b.age >= p.clear
        ? 'Gas capture ended before parity. '
        : 'The core and its envelope can still grow. ') +
    (b.captured > b.gas ? 'Lost ' + fmt(b.captured - b.gas) + ' M⊕ of gas.' : '')
  const other = surface(p, b, !spec.weak)
  $('geo').textContent = s.heat
    ? fmt(s.heat) +
      ' mW/m² of modeled heat flow gives a conductive scale of ' +
      fmt(s.scale) +
      ' km. ' +
      (spec.weak ? 'An intact lid' : 'Inherited weak zones') +
      ' would give ' +
      other.name.toLowerCase() +
      '.'
    : 'The lid experiment is outside its domain for this body.'
  $('history').hidden = !s.heat
  $('history').textContent = spec.weak ? 'Try an intact shell' : 'Try inherited weakness'
  const sizeRange = (bounds[b.size - 1] || 0) + ' – ' + (bounds[b.size] ?? '∞')
  $('explain').textContent =
    b.code +
    ' · ' +
    classes[b.family] +
    ', ' +
    sizeRange +
    ' M⊕, ' +
    (thermal[b.band] || 0) +
    ' – ' +
    (thermal[b.band - 1] ?? '∞') +
    ' K. The code is local to this study.'
  track()
}
let trackRows, trackKey
function track() {
  if (spec.mode === impactMode || spec.mode === classMode) return
  const { p } = items[index]
  const { ctx: g, w, h } = graph('track', 152)

  const color = getComputedStyle(document.body).color
  const map = (t) => 40 + ((w - 48) * (Math.log10(t) + 2)) / 6
  const key = JSON.stringify(p)
  if (key !== trackKey) {
    trackKey = key
    trackRows = Array.from({ length: 121 }, (_, i) => evolve(p, 10 ** (i / 20 - 2)))
  }
  const rows = trackRows
  const top = Math.log10(rows.reduce((m, b) => Math.max(m, b.mass), 0)) + 0.25,
    lo = Math.max(top - 7, Math.min(top - 2, Math.log10(rows[0].core)))
  const y = (m) => 20 + ((h - 43) * (top - Math.log10(m))) / (top - lo)
  for (let i = 0; i <= 3; i++) {
    const t = 10 ** (i * 2 - 2),
      x = map(t)
    g.textAlign = i === 0 ? 'left' : i === 3 ? 'right' : 'center'
    g.fillStyle = color
    g.fillText(age(t), x, h - 4)
    line(g, '#77889944', [
      [x, 19],
      [x, h - 21],
    ])
  }
  g.textAlign = 'right'
  for (let i = Math.ceil(lo); i <= top; i += Math.max(1, Math.floor((top - lo) / 3)))
    g.fillText('1e' + i, 34, y(10 ** i) + 3)
  g.textAlign = 'left'
  g.save()
  g.beginPath()
  g.rect(0, 18, w, h - 37)
  g.clip()
  g.setLineDash([3, 4])
  line(g, color, [
    [map(p.clear), 18],
    [map(p.clear), h - 17],
  ])
  g.setLineDash([])
  for (const [k, c, width] of [
    ['mass', '#239e9c', 4],
    ['core', '#e39a52', 1.8],
  ])
    line(
      g,
      c,
      rows.map((b) => [map(b.age), y(b[k])]),
      width,
    )
  line(
    g,
    color,
    [
      [map(spec.age), 18],
      [map(spec.age), h - 19],
    ],
    1.6,
  )
  g.restore()
  g.fillStyle = color
  g.fillText('M⊕', 8, 12)
  g.fillStyle = '#239e9c'
  g.fillText('━ Total', 60, 12)
  g.fillStyle = '#dc9044'
  g.fillText('━ Solids', 130, 12)
}
$('track').onclick = (e) => {
  stop()
  spec.age = 10 ** (6 * Math.max(0, Math.min(1, (e.offsetX - 40) / ($('track').clientWidth - 48))) - 2)
  update()
}
$('portrait').onpointerdown = (e) => $('portrait').setPointerCapture(e.pointerId)
$('portrait').onpointermove = (e) => {
  if ($('portrait').hasPointerCapture(e.pointerId)) {
    angle += e.movementX * 0.012
    portrait(150)
  }
}
$('portrait').onlostpointercapture = () => portrait()
$('weak').onchange = () => {
  spec.weak = $('weak').checked
  update()
}
$('history').onclick = () => $('weak').click()
$('lock').onchange = () => {
  spec.lock = $('lock').checked
  update()
}
$('age').oninput = () => {
  stop()
  spec.age = 10 ** +$('age').value
  update()
}
$('play').onclick = () => {
  if (clock) {
    stop()
    inspect()
    return
  }
  if (spec.age >= 4000) spec.age = 0.01
  $('play').textContent = 'Ⅱ Pause'
  clock = setInterval(() => {
    spec.age = Math.min(1e4, spec.age * 1.025)
    if (spec.age >= 1e4) stop()
    update()
  }, 32)
}
$('decode').onclick = () => $('notes').showModal()
window.addEventListener('resize', track)
window.addEventListener('themechange', track)
setup(
  'orbis',
  () => ({
    seed: +$('seed').value,
    spec,
    index,
    angle,
    items,
    cutaway: section.save(),
    disk: disk.save(),
    splats: splats.save(),
  }),
  (d) => {
    const { x, y, age, base, weak, lock, mode } = d.spec
    const field = fieldSettings(d.splats)
    if (d.disk !== undefined) validateDisk(d.disk)
    if (mode === impactMode || mode === classMode) {
      if (!Number.isFinite(d.angle) || d.index !== 0) throw Error()
      const recipe =
        mode === classMode
          ? { specimen: validateWorld(d.spec.specimen) }
          : { mix: validateImpact(d.spec.mix) }
      section.load(d.cutaway)
      disk.load(d.disk)
      splats.load(field)
      stop()
      spec = { mode, ...recipe }
      index = 0
      angle = d.angle
      return
    }
    if (
      !Object.hasOwn(axes, x) ||
      !Object.hasOwn(axes, y) ||
      x === y ||
      !Number.isFinite(age) ||
      age < 0.01 ||
      age > 10000 ||
      !Number.isFinite(d.angle)
    )
      throw Error()
    const vals = {}
    for (const [k, [low, high]] of Object.entries(limits)) {
      const v = base[k]
      if (!Number.isFinite(v) || v < (log(k) ? 10 ** low : low) || v > (log(k) ? 10 ** high : high))
        throw Error()
      vals[k] = v
    }
    const range = mode === 'Remnants' && x === 'solids' ? experiments.Remnants[3] : undefined
    if (
      !Number.isInteger(d.index) ||
      d.index < 0 ||
      d.index >= (range || axes[x][2]).length * axes[y][2].length
    )
      throw Error()
    section.load(d.cutaway)
    disk.load(d.disk)
    splats.load(field)
    stop()
    index = d.index
    angle = d.angle
    spec = { x, y, age, base: vals, weak: !!weak, lock: !!lock, range, mode: String(mode) }
  },
  rebuild,
)
function openCases() {
  if (spec?.mode !== classMode) choose(classMode)
  $('whatif').scrollIntoView({ block: 'start' })
}
$('experiments').append(button('What if ↓', openCases))
if (location.hash === '#whatif') openCases()
else if (location.hash === '#frost') choose(classMode, climates['Frost plains'])
else if (location.hash === '#grid') choose(classMode)
else if (location.hash === '#venus') choose(classMode, climates.Venus)
else
  choose(location.hash === '#classes' ? classMode : location.hash === '#impact' ? impactMode : 'Growth paths')
