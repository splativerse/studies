import { prepare, setup, labMode, display } from './lab.js'
import { climateFields, climate, validateEvent } from './climate.js'
import {
  atlas,
  presets,
  preset,
  liquids,
  liquidProps,
  forms,
  fields as core,
  available,
  value,
  clamp,
} from './model.js'
import { viewer, exportMesh } from './render.js'
const fields = { ...core, ...climateFields }
let latest
const $ = (id) => document.getElementById(id)
const main = viewer($('ocean'), true, (t, stats) => {
  $('fitStats').value = stats
    ? Math.round((1 - t) * 100) +
      '% fit · ' +
      num(stats.heightRMS) +
      ' m RMS · ' +
      num(stats.slopeRMS) +
      ' slope RMS'
    : '160² source'
})
function configure() {
  main.configure($('rep').value, +$('budget').value, $('detail').checked)
}
$('rep').onchange = $('budget').onchange = $('detail').onchange = configure
$('near').onclick = main.close
$('kernels').onclick = () => {
  stop()
  download(JSON.stringify({ ...recipe(), fit: main.snapshot() }), 'json')
}
const preview = viewer(document.createElement('canvas'), false)
let s = { base: preset('Ocean swell'), seed: 1729, time: 1, axis: ['form', 'fluid'], n: 4 }
let many = false,
  playing = false,
  previous,
  version = 0,
  animation
const num = (x) => String(+x.toPrecision(3))
const fmt = (key, v) =>
  key === 'fluid' ? liquids[v][0] : key === 'form' ? forms[v] : num(v) + ' ' + fields[key][1]
const add = (key, list) => list.forEach(([value, name]) => $(key).add(new Option(name, value)))
add(
  'preset',
  Object.keys(presets).map((k) => [k, k]),
)
$('preset').add(new Option('Custom', 'custom'))
$('preset').lastElementChild.disabled = true
add('process', Object.entries(forms))
add(
  'fluid',
  Object.entries(liquids).map(([k, [name]]) => [k, name]),
)
const axisName = (k) => fields[k]?.[0] ?? (k === 'fluid' ? 'Liquid' : 'Process')
const ids = ['x', 'y', 'z']
ids.forEach((id, i) => {
  $(id).onchange = () => {
    const key = $(id).value,
      index = s.axis.indexOf(key)
    if (index >= 0) s.axis[index] = s.axis[i]
    s.axis[i] = key
    s.axis = s.axis.filter(Boolean)
    sync()
    draw()
  }
})
$('n').onchange = () => {
  s.n = +$('n').value
  draw()
}
const inputs = {}
const groups = [
  ['Forcing', ['force', 'wind', 'heading', 'current', 'size', 'shelf']],
  ['Environment', ['span', 'depth', 'gravity', 'air']],
  ['Liquid properties', ['rho', 'mu', 'tension']],
]
function extra(name, keys) {
  const d = document.createElement('details')
  d.open = ['Forcing', 'Environment', 'Wave source', 'Heat & phase change'].includes(name)
  const title = document.createElement('summary')
  title.textContent = name
  d.append(title)
  for (const key of keys) {
    const row = document.createElement('div')
    const label = document.createElement('label'),
      out = document.createElement('output'),
      input = document.createElement('input')
    input.id = label.htmlFor = key
    label.textContent = fields[key][0]
    label.append(out)
    Object.assign(input, { type: 'range', min: 0, max: 1000 })
    const read = () =>
      input.dataset.low
        ? +input.dataset.low + ((input.dataset.high - input.dataset.low) * input.value) / 1000
        : value(key, +input.value / 1000)
    input.oninput = () => {
      out.value = fmt(key, read())
    }
    input.onchange = () => {
      s.base[key] = read()
      custom()
    }
    inputs[key] = { row, out, input }
    row.append(label, input)
    d.append(row)
  }
  $('controls').append(d)
  return d
}
groups.forEach((group) => extra(...group))
setup(extra, () => s.base, custom)
function sync() {
  prepare(s)
  const p = s.base
  $('process').value = p.form
  $('fluid').value = p.fluid
  $('seed').value = s.seed
  $('n').value = s.n
  ids.forEach((id, i) => {
    $(id).replaceChildren()
    if (i === 2) $('z').add(new Option('Z · No panels', ''))
    add(
      id,
      available(p).map((k) => [k, id.toUpperCase() + ' · ' + axisName(k)]),
    )
    $(id).value = s.axis[i] ?? ''
  })
  for (const [k, { row, out, input }] of Object.entries(inputs)) {
    if (p[k] === undefined) continue
    const [, , a, b, log] = fields[k]
    input.value = 1000 * (log ? Math.log(p[k] / a) / Math.log(b / a) : (p[k] - a) / (b - a))
    out.value = fmt(k, p[k])
    row.hidden = (k === 'shelf' && ![2, 6].includes(p.form)) || (k === 'air' && p.form === 6)
  }
  labMode(p, many)
  $('reference').textContent = liquids[p.fluid][4] + ' K reference · ' + num(p.span) + ' m window'
  $('material').textContent = liquids[p.fluid][0] + '  /  ' + num(p.gravity) + ' m/s²'
  $('title').textContent = forms[p.form]
}
function custom() {
  $('preset').value = 'custom'
  sync()
  draw()
}
$('preset').onchange = () => {
  s.base = preset($('preset').value)
  s.time = s.base.packet ? 18 : 1
  $('rate').value = s.base.form === 3 ? '.1' : '1'
  sync()
  draw()
}
$('process').onchange = () => {
  s.base.form = +$('process').value
  if (s.base.form !== 6) delete s.base.event
  custom()
}
$('fluid').onchange = () => {
  delete s.base.event
  Object.assign(s.base, liquidProps($('fluid').value))
  if (s.base.form === 6) s.base.startT = climate(s.base.fluid).startT
  custom()
}
$('seed').onchange = () => {
  if ($('seed').validity.valid) s.seed = +$('seed').value
  $('seed').value = s.seed
  draw()
}
$('roll').onclick = () => {
  s.seed = crypto.getRandomValues(new Uint32Array(1))[0]
  sync()
  draw()
}
window.addEventListener('themechange', () => {
  if (latest && !many) section(latest)
})
function section(f) {
  const dark = document.documentElement.style.colorScheme === 'dark'
  latest = f
  display(f)
  const canvas = $('cross'),
    ctx = canvas.getContext('2d')
  const w = (canvas.width = 2 * canvas.clientWidth),
    h = (canvas.height = 136)
  const scale = (h - 10) / Math.max(f.max, -f.min, 1e-9) / 2
  ctx.beginPath()
  ctx.moveTo(0, h / 2)
  ctx.lineTo(w, h / 2)
  ctx.strokeStyle = dark ? '#4b6971' : '#bed5d4'
  ctx.stroke()
  ctx.beginPath()
  for (let x = 0; x <= f.n; x++) ctx.lineTo((w * x) / f.n, h / 2 - f.h[x + (f.n / 2) * (f.n + 1)] * scale)
  ctx.strokeStyle = dark ? '#6ae0d8' : '#007776'
  ctx.lineWidth = 3
  ctx.stroke()
  ctx.lineTo(w, h)
  ctx.lineTo(0, h)
  ctx.fillStyle = dark ? '#6ae0d82b' : '#108d8c1c'
  ctx.fill()
  $('relief').value = num(f.min) + ' … ' + num(f.max) + ' m'
  $('now').value = s.time.toFixed(3) + ' s'
  $('time').max = Math.max(120, s.time)
  $('time').value = s.time
}
function resize() {
  if (many) return
  const node = $('view')
  main.resize(
    node.clientWidth * Math.min(devicePixelRatio, 1.6),
    node.clientHeight * Math.min(devicePixelRatio, 1.6),
  )
  section(main.tick(s.time))
}
function stop() {
  cancelAnimationFrame(animation)
  playing = false
  $('play').textContent = '▶ Play'
}
function draw() {
  stop()
  version++
  if (many) return grid(version)
  const p = s.base
  section(main.set(p, s.seed, 160, s.time))
  const d = main.info()
  $('numbers').replaceChildren()
  for (const [label, val, unit] of [
    ['Period', d.period, 's'],
    ['Phase speed', d.speed, 'm/s'],
    ['Crossover', d.crossover * 1000, 'mm'],
    ['Damping', d.damping, 's⁻¹'],
    ['Froude', d.Fr, ''],
    ['Reynolds', d.Re, ''],
  ]) {
    const box = document.createElement('div')
    box.className = 'measure'
    box.innerHTML = '<span>' + label + '</span><b>' + num(val) + ' ' + unit + '</b>'
    $('numbers').append(box)
  }
}
async function grid(token) {
  const a = $('array')
  a.replaceChildren()
  const panels = atlas(s)
  for (const [i, rows] of panels.entries()) {
    const head = document.createElement('h2'),
      g = document.createElement('div')
    head.textContent = s.axis[2]
      ? axisName(s.axis[2]) + ' · ' + fmt(s.axis[2], rows[0][0][s.axis[2]])
      : axisName(s.axis[0]) + ' →    /    ' + axisName(s.axis[1]) + ' ↓'
    g.className = 'grid'
    g.style.gridTemplateColumns = 'repeat(' + s.n + ',minmax(125px,1fr))'
    a.append(head, g)
    for (const row of rows)
      for (const p of row) {
        if (token !== version) return
        const tile = document.createElement('button')
        const img = document.createElement('canvas')
        img.width = 300
        img.height = 200
        preview.set(p, s.seed, 64, s.time)
        img.getContext('2d').drawImage(preview.canvas, 0, 0)
        tile.append(
          img,
          s.axis
            .slice(0, 2)
            .map((k) => fmt(k, p[k]))
            .join(' · '),
        )
        tile.onclick = () => {
          s.base = { ...p }
          $('preset').value = 'custom'
          sync()
          tab(false)
        }
        g.append(tile)
        if (g.childElementCount % 3 === 0) await new Promise(requestAnimationFrame)
      }
  }
}
function tab(on) {
  many = on
  $('singlePanel').hidden = many
  $('atlasPanel').hidden = !many
  labMode(s.base, many)
  $('many').setAttribute('aria-pressed', many)
  $('glb').hidden = many
  $('save').textContent = many ? 'Save array' : 'Save JSON'
  document.querySelector('section').scrollTop = 0
  draw()
}
$('many').onclick = () => tab(true)
function gotoLab(lab) {
  if ((s.base.form === 6) !== lab) {
    $('preset').value = lab ? 'Swell over a shelf' : 'Ocean swell'
    s.base = preset($('preset').value)
    sync()
  }
  tab(false)
}
$('lab').onclick = () => gotoLab(true)
$('single').onclick = () => gotoLab(false)
$('reset').onclick = main.reset
$('time').oninput = () => {
  stop()
  s.time = +$('time').value
  section(main.tick(s.time))
}
function animate(t) {
  if (!playing) return
  s.time += Math.min(0.1, (t - previous) / 1000) * +$('rate').value
  if (s.time >= 1e6) s.time = 0
  previous = t
  section(main.tick(s.time))
  animation = requestAnimationFrame(animate)
}
$('play').onclick = () => {
  if (playing) return stop()
  playing = true
  previous = performance.now()
  $('play').textContent = 'Ⅱ Pause'
  animation = requestAnimationFrame(animate)
}
function download(data, ext) {
  const a = document.createElement('a'),
    url = URL.createObjectURL(new Blob([data]))
  a.href = url
  a.download = 'hydros-' + s.seed + '.' + ext
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
const recipe = () => ({ tool: 'Hydros', version: 1, ...s })
$('report').onclick = () => {
  stop()
  const { col, bands, env, dx, dt } = latest.transport
  download(
    JSON.stringify(
      { ...recipe(), study: { dx, dt, environment: env, budget: latest.budget, transect: col, bands } },
      null,
      2,
    ),
    'json',
  )
}
$('save').onclick = () =>
  download(JSON.stringify({ ...recipe(), panels: many ? atlas(s) : undefined }, null, 2), 'json')
$('glb').onclick = async () => {
  stop()
  $('glb').disabled = true
  try {
    download(await exportMesh(recipe()), 'glb')
  } finally {
    $('glb').disabled = false
  }
}
$('notes').onclick = () => {
  $('guide').showModal()
  stop()
}
$('close').onclick = () => $('guide').close()
$('removeEvent').onclick = () => {
  delete s.base.event
  custom()
}
$('open').onclick = () => $('file').click()
$('file').onchange = async (e) => {
  try {
    const r = JSON.parse(await e.target.files[0].text())
    if (r.tool === 'Atmos precipitation') {
      validateEvent(r)
      const cold = r.material === 'CH4'
      const match = cold ? s.base.fluid === 'methane' : ['sea', 'water', 'brine'].includes(s.base.fluid)
      if (!match || s.base.form !== 6) {
        s.base = preset(cold ? 'Titan freeze' : 'Wind fetch')
        if (Number.isFinite(r.gravity)) s.base.gravity = clamp(r.gravity, 0.2, 32)
        if (Number.isFinite(r.pressureKPa)) s.base.pressure = clamp(r.pressureKPa, 0.2, 400)
      }
      s.base.event = r
      $('preset').value = 'custom'
      sync()
      tab(false)
      return
    }
    if (r.tool !== 'Hydros' || r.version !== 1) throw Error('Select a Hydros v1 recipe.')
    const { base, seed, time, axis, n } = r
    const next = { base, seed, time, axis, n }
    atlas(next)
    if (!r.fit) {
      $('rep').value = 'source'
      configure()
    }
    if (r.fit && [384, 1024, 2304].includes(r.fit.rows?.length)) {
      $('rep').value = 'gaussian'
      $('budget').value = r.fit.rows.length
      configure()
    }
    s = next
    $('preset').value = 'custom'
    sync()
    tab(!!r.panels)
  } catch (err) {
    alert(err.message)
  } finally {
    e.target.value = ''
  }
}
window.addEventListener('resize', resize)
if (['#ice', '#floes'].includes(location.hash)) $('preset').value = 'Titan freeze'
if (location.hash === '#packet') {
  $('preset').value = 'Passing wave group'
  s.time = 18
}
if (location.hash === '#atlas') $('preset').value = 'Ocean swell'
if (location.hash === '#titan') $('preset').value = 'Titan lake'
if (location.hash === '#lava') $('preset').value = 'Lava run'
s.base = preset($('preset').value)
if (location.hash === '#floes') s.base.pores = 15
sync()
tab(location.hash === '#atlas')

if (location.hash === '#hybrid') {
  $('rep').value = 'hybrid'
  configure()
}

if (['#ice', '#floes'].includes(location.hash)) {
  $('pores').closest('details').open = true
  $('pores').scrollIntoView({ block: 'nearest' })
}
