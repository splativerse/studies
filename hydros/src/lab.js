import { climate, climateFields, gases } from './climate.js'
import { available } from './model.js'
const $ = (id) => document.getElementById(id)
const num = (x) => (Math.abs(x) < 1e-7 ? '0' : String(+x.toPrecision(3)))
const kg = (x) => num(x) + ' kg/m²'
const watts = (x) => num(x) + ' W/m'
export function prepare(s) {
  const p = s.base
  if (p.form === 6) {
    s.base = { ...climate(p.fluid), ...p }
    if (!s.axis.every((k) => available(p).includes(k))) s.axis = ['pressure', 'wind']
  } else if (!s.axis.every((k) => available(p).includes(k))) s.axis = ['form', 'fluid']
}
export function setup(extra, get, redraw) {
  for (const [title, list] of [
    ['Wave source', ['windAngle', 'drag']],
    ['Gas above the liquid', ['pressure', 'gasT', 'mix', 'humidity']],
    [
      'Heat & phase change',
      ['startT', 'hours', 'flux', 'albedo', 'bedDelta', 'mixed', 'initialIce', 'pores'],
    ],
  ]) {
    const box = extra(title, list)
    box.className = 'labOnly'
    if (list.includes('mix')) {
      const gas = $('gas')
      for (const k in gases) gas.add(new Option('N₂ + ' + k, k))
      gas.onchange = () => {
        get().gas = gas.value
        redraw()
      }
      box.insertBefore($('mixLabel'), $('mix').parentElement)
    }
    if (list.includes('drag')) box.insertBefore($('packetLabel'), $('windAngle').parentElement)
  }
  $('packet').onchange = () => {
    get().packet = $('packet').checked
    redraw()
  }
}
export function labMode(p, many) {
  const on = p.form === 6
  document.querySelectorAll('.labOnly').forEach((x) => (x.hidden = !on))
  $('analysis').hidden = !on
  $('lab').setAttribute('aria-pressed', on && !many)
  $('single').setAttribute('aria-pressed', !on && !many)
  $('view').classList.toggle('lab', on)
  $('packet').checked = p.packet === true
  $('gas').value = p.gas
  $('numbers').hidden = on
  $('trace').hidden = on
  if (on) {
    $('deposit').hidden = !p.event
    if (p.event)
      $('depositRead').textContent =
        'Precipitation · ' + p.event.material + ' · ' + kg(p.event.liquidKgM2 + p.event.solidKgM2)
    const water = ['sea', 'water', 'methane', 'brine'].includes(p.fluid)
    for (const id of ['pores', 'initialIce', 'humidity']) $(id).parentElement.hidden = !water
    for (const id of ['startT', 'gasT']) {
      const methane = p.fluid === 'methane'
      const [min, max] = methane
        ? [76, 118]
        : id === 'startT' && p.fluid === 'basalt'
          ? [1250, 1550]
          : [230, 365]
      $(id).min = 0
      $(id).max = 1000
      $(id).dataset.low = Math.min(min, p[id])
      $(id).dataset.high = Math.max(max, p[id])
      $(id).value = (1000 * (p[id] - $(id).dataset.low)) / ($(id).dataset.high - $(id).dataset.low)
    }
  }
}
function entries(id, data) {
  const node = $(id)
  if (node.children.length !== data.length) {
    node.replaceChildren(
      ...data.map(() => {
        const row = document.createElement('div')
        row.className = 'values'
        row.append(document.createElement('span'), document.createElement('output'))
        return row
      }),
    )
  }
  data.forEach(([name, x], i) => {
    const row = node.children[i]
    if (row.firstChild.textContent !== name) row.firstChild.textContent = name
    if (row.lastChild.value !== x) row.lastChild.value = x
  })
}
function plot(node, series, index) {
  const w = node.clientWidth * 2,
    h = 2 * node.clientHeight
  if (!w) return
  if (node.width !== w || node.height !== h) {
    node.width = w
    node.height = h
  }
  const ctx = node.getContext('2d')
  ctx.clearRect(0, 0, w, h)
  for (const [values, color, fill] of series) {
    const peak = Math.max(1e-12, ...values.map(Math.abs))
    ctx.beginPath()
    values.forEach((v, i) => ctx.lineTo((w * i) / (values.length - 1), h - 4 - ((h - 10) * v) / peak))
    ctx.lineWidth = 3
    ctx.strokeStyle = color
    ctx.stroke()
    if (fill) {
      ctx.lineTo(w, h)
      ctx.lineTo(0, h)
      ctx.fillStyle = color + '26'
      ctx.fill()
    }
  }
  if (index != null) {
    ctx.fillStyle = document.documentElement.style.colorScheme === 'dark' ? '#d6eaed' : '#193c46'
    ctx.fillRect((index * w) / 95, 0, 2, h)
  }
}
let latest
export function display(f) {
  if (!f.transport) return
  latest = f
  const { transport: m, budget: b } = f,
    { env: e, col, bands } = m
  cut(f)
  const at = +$('probe').value,
    row = col[at]
  const local = bands[3].cells[at]
  $('probeRead').value = num((at + 0.5) * m.dx) + ' m  /  ' + num(row.depth) + ' m deep'
  const dark = document.documentElement.style.colorScheme === 'dark'
  plot(
    $('fetchPlot'),
    [
      [col.map((r) => r.power), dark ? '#6ae0d8' : '#047376', true],
      [col.map((r) => r.hs), dark ? '#acbfff' : '#5266a0'],
      [col.map((r) => r.break), dark ? '#ffab76' : '#ce632d', true],
    ],
    at,
  )
  $('rateRead').textContent =
    'Group ' +
    num(local.speed) +
    ' m/s   ·   Crest ' +
    num(bands[3].freq / local.k) +
    ' m/s   ·   Hs ' +
    num(row.hs) +
    ' m   ·   ' +
    watts(row.power)
  const last = e.history.at(-1)
  const phase = e.ice ? (e.frozen > 0 ? (e.ice.floats ? 'Floating' : 'On bed') : 'Liquid') : 'No ice law'
  $('material').textContent =
    (e.material === 'H2O' ? 'Water' : e.material === 'CH4' ? 'Methane' : e.material) +
    '  /  ' +
    e.T.toFixed(2) +
    ' K  /  ' +
    num(e.air) +
    ' kg/m³ gas'
  $('title').textContent =
    e.frozen > 0
      ? e.ice.floats
        ? 'Floating ice'
        : 'Sinking ice'
      : b.storage !== 0
        ? 'Passing wave group'
        : b.incoming === 0
          ? 'Wind fetch'
          : 'Swell transport'
  entries('power', [
    ['Swell in', watts(b.incoming)],
    ['Precipitation', watts(b.rain)],
    ['Wind input', watts(b.wind)],
    ['Current work', watts(b.current)],
    ['Viscous loss', watts(b.visc)],
    ['Bed friction', watts(b.bed)],
    ['Ice damping', watts(b.ice)],
    ['Breaking', watts(b.breaking)],
    ['Storage rate', watts(b.storage)],
    ['Leaving', watts(b.outgoing)],
  ])
  entries('phases', [
    ['Air density', num(e.air) + ' kg/m³'],
    ['Mixed layer', num(e.T) + ' K'],
    ['Vapor', kg(last.vapor)],
    ['Liquid', kg(last.liquid)],
    ['Solid', kg(last.solid)],
    ['Solid share', num(e.frozen * 100) + '% · ' + phase],
    ['Bulk solid', e.ice ? num(e.ice.bulk) + ' kg/m³' : '—'],
    ['Neutral porosity', e.ice?.threshold != null ? num(e.ice.threshold) + '%' : '—'],
    ['Cover / bed ice', num(100 * e.cover) + '% / ' + num(e.bedIce) + ' m'],
  ])
  $('phaseTitle').textContent = e.material + ' · mass per area'
  const heat = (x) => num(x / 1e6) + ' MJ/m²'
  entries('thermal', [
    ['Stellar gain', heat(e.ledger.stellar)],
    ['Net radiation', heat(e.ledger.radiation)],
    ['Gas exchange', heat(e.ledger.air)],
    ['Bed exchange', heat(e.ledger.bed)],
    ['Wave losses', heat(e.ledger.waves)],
    ['Precipitation', heat(e.rainHeat)],
    ['Latent change', heat(e.phaseJ)],
    ['Net to gas', kg(e.evaporation)],
  ])
  $('flag').textContent = e.invalid
    ? 'Outside the liquid or vapor model range. Treat this as a hypothetical state.'
    : e.limited
      ? 'Thermal step limited at these settings. Treat the result as exploratory.'
      : ''
  $('phaseBar').style.background =
    'linear-gradient(to right,#aecbd8 ' +
    (100 * last.solid) / e.inventory +
    '%, #078789 ' +
    (100 * last.solid) / e.inventory +
    '% ' +
    100 * (1 - last.vapor / e.inventory) +
    '%,#e4ad68 0)'
}
$('probe').oninput = () => {
  if (latest) display(latest)
}
$('fetchPlot').onclick = (e) => {
  $('probe').value = (95 * e.offsetX) / e.target.clientWidth
  $('probe').oninput()
}

// Side view along the propagation axis through the center of the square.
// The illustrated vertical thickness is enlarged for thin deposits.
function cut(f) {
  const { env: e, col, ux, uz, length } = f.transport,
    canvas = $('cut')
  const w = canvas.clientWidth * 2,
    h = 190,
    n = f.n
  if (!w) return
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
  }
  const ctx = canvas.getContext('2d'),
    methane = e.material === 'CH4'
  const water = ctx.createLinearGradient(0, 46, 0, h)
  water.addColorStop(0, methane ? '#c48745' : '#178a9a')
  water.addColorStop(1, methane ? '#573c29' : '#103f57')
  ctx.fillStyle = '#e0ebf1'
  ctx.fillRect(0, 0, w, h)
  const width = 1 / Math.max(Math.abs(ux), Math.abs(uz))
  const scale = 110 / Math.max(0.0001, col[0].depth + e.bedIce + e.cover * e.layer)
  const heightScale = Math.min(scale, 31 / Math.max(1e-8, f.max, -f.min))
  for (let i = 0; i < w; i++) {
    const t = (i / w - 0.5) * width
    const j = Math.round(n * (0.5 + ux * t)) + (n + 1) * Math.round(n * (0.5 + uz * t))
    const y = 50 - heightScale * f.h[j]
    const bed = 50 + scale * (f.bed[j] + e.cover * e.layer + e.bedIce)
    ctx.fillStyle = water
    ctx.fillRect(i, y, 1, h - y)
    ctx.fillStyle = '#655748'
    ctx.fillRect(i, bed, 1, h - bed)
    ctx.fillStyle = '#d8f6ff'
    if (e.bedIce) ctx.fillRect(i, bed - Math.max(5, scale * e.bedIce), 1, Math.max(5, scale * e.bedIce))
    if (f.ice[j] > 0.35) ctx.fillRect(i, y - 2, 1, Math.max(6, e.layer * scale))
  }
  $('sliceRead').textContent = e.frozen
    ? e.ice.floats
      ? 'Floating cover · ' + num(100 * e.cover) + '%'
      : 'Bed deposit · ' + num(e.bedIce) + ' m'
    : 'Open surface'
}
