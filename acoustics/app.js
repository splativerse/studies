import { RATE, clamp } from './dsp.js'
import { wav } from './wav.js'
import { channel, path, defaults, media } from './physics.js'
import { geometry, reflections } from './echo.js'
import { recipe, loadRecipe, pathFields, headFields, walls } from './recipe.js'

const $ = (id) => document.getElementById(id),
  animal = STUDY === 'animalia'
const sources = SOURCES
const presets = PRESETS
const shapes = {
  open: [0, 0, 0, 0],
  wall: [65, 0, 0, 0],
  slope: [55, 32, 0, 0],
  parallel: [45, 0, 70, 0],
  valley: [40, 23, 70, -15],
}
const names = Object.keys(presets)
const makePreset = (name) => {
  const [source, medium, range, custom] = presets[name]
  return { ...recipe(sources, source, medium), range, ...custom }
}
let p = makePreset(names[0]),
  take,
  revision = 0,
  timer,
  view = animal ? 'log' : 'atlas',
  wet = true
let ctx,
  volume,
  nodes = [],
  buffers = [],
  started = 0,
  offset = 0,
  playing = false,
  resume = false,
  frame
const workerURL = URL.createObjectURL(new Blob([WORKER], { type: 'text/javascript' }))
const fmt = (v, n = 1) => v.toLocaleString('en-US', { maximumFractionDigits: n })
const time = (v) => (v < 1 ? fmt(v * 1000, 2) + ' ms' : v.toFixed(3) + ' s')
const db = (v) => fmt(v, 2) + ' dB'
const probe = () => Math.round(50 * 200 ** ((+$('hz').value - 1) / 99))
const match = () => ($('match').checked ? take.boost : 1)
const status = (message) => ($('status').textContent = message)
const button = (text, fn) => {
  const b = document.createElement('button')
  b.textContent = text
  b.onclick = fn
  return b
}
for (const [id, list] of [
  ['source', sources],
  ['medium', media],
])
  for (const [key, x] of Object.entries(list)) $(id).add(new Option(x.name, key))
for (const name of names)
  $('examples').append(
    button(name, () => {
      const next = makePreset(name)
      for (const [key] of headFields) next[key] = p[key]
      p = next
      view = p.echo ? 'rays' : animal || p.source === 'thunder' ? 'log' : 'atlas'
      controls()
      schedule()
    }),
  )
$('options').onclick = () => {
  const button = $('options')
  button.setAttribute('aria-expanded', button.getAttribute('aria-expanded') !== 'true')
}
const nature = sources.nature
$('sceneTitle').textContent = animal ? 'Animal layers' : 'Environment layers'
for (const name of Object.keys(nature.mixes)) $('scene').add(new Option(name, name))
function sceneName() {
  const selected = Object.entries(nature.mixes).find(([, mix]) =>
    Object.keys(mix).every((k) => mix[k] === p[k]),
  )
  $('scene').value = selected?.[0] ?? ''
}
$('scene').onchange = () => {
  Object.assign(p, nature.mixes[$('scene').value], { muted: 0, solo: 0 })
  controls()
  schedule()
}
$('clearMix').onclick = () => {
  for (const [key] of nature.layers) p[key] = 0
  p.muted = p.solo = 0
  updateMix()
  schedule(true)
}
$('unmute').onclick = () => {
  p.muted = p.solo = 0
  updateMix()
  schedule(true)
}
const faders = nature.layers.map(([key, label], i) => {
  const el = document.createElement('div')
  const bit = 1 << i
  const name = document.createElement('label'),
    value = document.createElement('output')
  const input = document.createElement('input')
  input.id = 'layer-' + key
  name.htmlFor = input.id
  name.textContent = label
  Object.assign(input, { type: 'range', min: 0, max: 100, step: 1 })
  input.oninput = () => {
    p[key] = +input.value / 100
    updateMix()
    schedule(true)
  }
  function toggle(field, title) {
    const btn = button(title[0], () => {
      p[field] ^= bit
      if (p[field] & bit) {
        p[field === 'solo' ? 'muted' : 'solo'] &= ~bit
        if (field === 'solo' && !p[key]) p[key] = 0.35
      }
      updateMix()
      schedule(true)
    })
    btn.title = title + ' ' + label
    btn.setAttribute('aria-label', btn.title)
    return btn
  }
  const mute = toggle('muted', 'Mute'),
    solo = toggle('solo', 'Solo')
  el.append(name, value, mute, solo, input)
  $('layers').append(el)
  return () => {
    const muted = !!(p.muted & bit),
      selected = !!(p.solo & bit)
    input.value = Math.round(p[key] * 100)
    value.textContent = input.value + '%'
    mute.setAttribute('aria-pressed', muted)
    solo.setAttribute('aria-pressed', selected)
    el.classList.toggle('active', !!p[key] && !muted && (!p.solo || selected))
  }
})
function updateMix() {
  sceneName()
  faders.forEach((update) => update())
  $('unmute').disabled = !(p.muted || p.solo)
}

function fields(id, specs) {
  const el = $(id)
  el.replaceChildren()
  for (const [key, label, unit, min, max, step] of specs) {
    const row = document.createElement('label'),
      out = document.createElement('output'),
      input = document.createElement('input')
    row.className = 'control'
    Object.assign(input, { type: 'range', min, max, step, id: key, value: p[key] })
    input.setAttribute('aria-label', label)
    const update = () => {
      const exponential = unit.startsWith('log₂ ')
      const number = exponential ? 2 ** p[key] : p[key]
      out.textContent = fmt(number, 2) + (unit ? ' ' + (exponential ? unit.slice(5) : unit) : '')
    }
    input.oninput = () => {
      p[key] = +input.value
      update()
      if (id === 'sourceControls' && p.source === 'nature') sceneName()
      if (id === 'wallControls') {
        $('shape').value = 'custom'
        view = 'rays'
        wallVisibility()
      }
      schedule(id === 'headControls')
    }
    row.append(label, out, input)
    el.append(row)
    update()
  }
}
function wallVisibility() {
  for (const [key] of walls)
    $(key).parentElement.hidden = key !== 'echo' && (!p.echo || (key === 'tilt' && !p.second))
  $('echo').parentElement.hidden = $('shape').value === 'open'
}
function controls() {
  $('source').value = p.source
  $('medium').value = p.medium
  $('seed').value = p.seed
  const source = sources[p.source]
  const note = source.hints?.[p.medium] ?? source.hint
  const context = [note, media[p.medium].hint].filter(Boolean).join(' ')
  $('context').textContent = context
  $('context').hidden = !context
  fields('mediumControls', media[p.medium].fields)
  $('mixer').hidden = p.source !== 'nature'
  if (!$('mixer').hidden) updateMix()
  fields('sourceControls', source.settings ?? source.fields)
  fields('pathControls', pathFields)
  $('binaural').checked = !!p.binaural
  fields('headControls', p.binaural ? headFields.slice(1) : [])
  fields('wallControls', walls)
  $('shape').value =
    Object.keys(shapes).find((k) => shapes[k].every((v, i) => v === p[walls[i][0]])) || 'custom'
  wallVisibility()
  $('roll').disabled = ['pulse', 'sweep'].includes(p.source)
}
function medium(id) {
  const next = recipe(sources, p.source, id, p.seed)
  for (const [k] of [...sources[p.source].fields, ...pathFields, ...headFields, ...walls]) next[k] = p[k]
  p = next
  controls()
  schedule()
}
$('source').onchange = () => {
  const source = $('source').value
  for (const [key] of sources[p.source].fields) delete p[key]
  p.source = source
  for (const [key, , , , , , v] of sources[source].fields) p[key] = v
  controls()
  schedule()
}
$('medium').onchange = () => medium($('medium').value)
$('binaural').onchange = () => {
  p.binaural = Number($('binaural').checked)
  fields('headControls', p.binaural ? headFields.slice(1) : [])
  schedule(true)
}
$('shape').onchange = () => {
  const list = shapes[$('shape').value]
  if (list) list.forEach((x, i) => (p[walls[i][0]] = x))
  if (!list && !p.echo) p.echo = 45
  view = 'rays'
  controls()
  if (!list) {
    $('shape').value = 'custom'
    wallVisibility()
  }
  schedule()
}
$('roll').onclick = () => {
  p.seed = crypto.getRandomValues(new Uint32Array(1))[0]
  $('seed').value = p.seed
  schedule()
}
$('seed').onchange = () => {
  if ($('seed').validity.valid && $('seed').value) p.seed = +$('seed').value
  $('seed').value = p.seed
  schedule()
}
let preservePosition = false
function schedule(remix = false) {
  preservePosition = remix && !!take
  if (playing && !preservePosition) {
    pause()
    resume = true
  }
  if (!preservePosition) {
    take = null
    $('cursor').hidden = true
  }
  revision++
  clearTimeout(timer)
  $('play').disabled = $('seek').disabled = $('audio').disabled = $('save').disabled = true
  status('Rendering…')
  analysis()
  timer = setTimeout(() => worker.postMessage({ p, revision }), 100)
}
const worker = new Worker(workerURL)
worker.onmessage = ({ data }) => {
  if (data.revision !== revision) return
  const remix = preservePosition && playing
  take = data.result
  buffers = []
  if (!preservePosition || offset >= take.duration) offset = 0
  $('play').disabled = $('seek').disabled = $('audio').disabled = $('save').disabled = false
  $('seek').max = take.duration
  status(take.duration.toFixed(1) + ' s   /   24 kHz stereo')
  drawMaps()
  analysis()
  if (remix) {
    play(true)
    return
  }
  monitor()
  clock()
  if (resume) {
    resume = false
    play()
  }
}
worker.onerror = () => {
  status('Audio render failed')
  resume = false
}
function clock() {
  if (!take) return
  const t = playing ? Math.max(0, ctx.currentTime - started) : offset
  if (t >= take.duration) {
    pause()
    offset = 0
    clock()
    if ($('repeat').checked) play()
    return
  }
  $('seek').value = t
  $('clock').textContent = t.toFixed(2) + ' / ' + take.duration.toFixed(2) + ' s'
  $('cursor').hidden = false
  $('cursor').style.left = (100 * t) / take.duration + '%'
  if ((animal || p.source === 'thunder') && view === 'log') {
    const rows = $('rows').rows
    take.log.forEach((e, i) => {
      const t0 = wet ? e.arrival : e.start
      rows[i]?.classList.toggle('selected', t0 !== null && t >= t0 && t < t0 + e.duration)
    })
  }
  if (playing) frame = requestAnimationFrame(clock)
}
function pause() {
  if (playing) offset = Math.min(take.duration, Math.max(0, ctx.currentTime - started))
  playing = false
  cancelAnimationFrame(frame)
  for (const n of nodes) {
    n.stop()
    n.disconnect()
  }
  nodes = []
  $('play').textContent = '▶ Play'
}
function play(remix = false) {
  if (!take) return
  if (!ctx) {
    ctx = new AudioContext()
    volume = ctx.createGain()
    volume.connect(ctx.destination)
  }
  ctx.resume().catch(() => status('Enable audio in the browser'))
  if (offset >= take.duration) offset = 0
  volume.gain.value = +$('volume').value / 100
  const at = ctx.currentTime + 0.015
  if (remix) {
    // Crossfade at the same sample position so sustained layers stay continuous.
    cancelAnimationFrame(frame)
    offset = (at - started) % take.duration
    for (const old of nodes) {
      old.level.setTargetAtTime(0, at, 0.012)
      old.stop(at + 0.1)
    }
  }
  nodes = [take.source, take.listener].map((channels, i) => {
    if (!buffers[i]) {
      const b = ctx.createBuffer(2, take.listener[0].length, RATE)
      channels.forEach((samples, j) => b.copyToChannel(samples, j))
      buffers[i] = b
    }
    const node = ctx.createBufferSource(),
      control = ctx.createGain()
    node.buffer = buffers[i]
    node.level = control.gain
    node.level.value = 0
    node.connect(control)
    control.connect(volume)
    node.onended = () => control.disconnect()
    node.start(at, offset)
    return node
  })
  started = at - offset
  playing = true
  monitor(at)
  $('play').textContent = 'Ⅱ Pause'
  clock()
}
function seek(t) {
  if (!take) return
  const run = playing
  pause()
  offset = clamp(t, 0, take.duration - 0.002)
  if (run) play()
  else clock()
}
function monitor(at = ctx?.currentTime) {
  $('wet').setAttribute('aria-pressed', wet)
  $('dry').setAttribute('aria-pressed', !wet)
  if (!take) return
  if (playing) {
    nodes[0].level.setTargetAtTime(wet ? 0 : 1, at, 0.012)
    nodes[1].level.setTargetAtTime(wet ? match() : 0, at, 0.012)
  }
  const change = 20 * Math.log10(match())
  $('gain').textContent =
    p.medium === 'vacuum'
      ? 'No path'
      : match() === 1
        ? 'Actual loss'
        : (change > 0 ? '+' : '') + db(change) + ' monitor'
}
$('play').onclick = () => (playing ? pause() : play())
$('restart').onclick = () => seek(0)
$('seek').oninput = (e) => seek(+e.target.value)
$('volume').oninput = () => volume?.gain.setTargetAtTime(+$('volume').value / 100, ctx.currentTime, 0.02)
$('wet').onclick = () => {
  wet = true
  monitor()
}
$('dry').onclick = () => {
  wet = false
  monitor()
}
$('match').onchange = () => {
  monitor()
  drawMaps()
}
window.addEventListener('pagehide', () => {
  pause()
  resume = false
})

const palette = [
  [17, 15, 33],
  [36, 32, 76],
  [87, 58, 143],
  [182, 72, 139],
  [249, 133, 88],
  [255, 210, 126],
  [255, 255, 225],
]
function paint(id, map, gain) {
  const canvas = $(id),
    { cols, rows, db } = map
  const g = canvas.getContext('2d')
  canvas.width = cols
  canvas.height = rows
  const data = g.createImageData(cols, rows)
  for (let i = 0; i < db.length; i++) {
    const t = clamp((db[i] + gain + 90) / 90, 0, 0.9999) * 6
    const j = Math.floor(t)
    for (let c = 0; c < 3; c++)
      data.data[4 * i + c] = palette[j][c] + (palette[j + 1][c] - palette[j][c]) * (t - j)
    data.data[4 * i + 3] = 255
  }
  g.putImageData(data, 0, 0)
  g.font = '9px monospace'
  for (const f of [100, 1000, 5000]) {
    const y = (rows - 1) * (1 - Math.log(f / 40) / Math.log(250))
    g.fillStyle = '#f7eaff26'
    g.fillRect(0, y, cols, 1)
    g.fillStyle = '#110f2199'
    g.fillRect(0, y - 6, 23, 11)
    g.fillStyle = '#f9f2ff'
    g.fillText(f >= 1000 ? f / 1000 + 'k' : '100', 3, y + 2)
  }
}
function drawMaps() {
  if (!take) return
  paint('sourceMap', take.sourceMap, 0)
  paint('listenerMap', take.listenerMap, 20 * Math.log10(match()))
  $('sourceLabel').textContent = sources[p.source].name
  $('listenerLabel').textContent = media[p.medium].name + ' · ' + p.range + ' m' +
    (p.binaural ? ' · Binaural ' + p.yaw + '°' : '')
  const scale = document.querySelector('.scale')
  scale.replaceChildren()
  for (let n = 0; n <= 6; n++) {
    const span = document.createElement('span')
    span.textContent = ((n * take.duration) / 6).toFixed(1) + ' s'
    scale.append(span)
  }
}
for (const id of ['sourceMap', 'listenerMap']) {
  $(id).onclick = (e) => {
    if (take) seek((take.duration * e.offsetX) / $(id).clientWidth)
  }
  $(id).onmousemove = (e) => {
    if (!take) return
    const f = 40 * 250 ** (1 - e.offsetY / $(id).clientHeight)
    $('probe').textContent =
      ((take.duration * e.offsetX) / $(id).clientWidth).toFixed(2) + ' s · ' + fmt(f, 0) + ' Hz'
  }
}
function diagram() {
  if (view !== 'rays') return
  const el = $('diagram'),
    w = el.clientWidth,
    h = el.clientHeight
  el.width = w * 2
  el.height = h * 2
  const g = el.getContext('2d')
  g.scale(2, 2)
  const { source, ear, walls, rays } = geometry(p)
  const points = [source, ear, ...rays.flatMap((r) => r.points)]
  const X = Math.max(...points.map((q) => Math.abs(q[0]))),
    Y = Math.max(1, ...points.map((q) => Math.abs(q[1])))
  const scale = Math.min((w - 86) / (X * 2), (h - 32) / (Y * 2))
  function line(list, color, width) {
    g.strokeStyle = color
    g.lineWidth = width
    g.beginPath()
    for (const [x, y] of list) g.lineTo(w / 2 + x * scale, h / 2 - y * scale)
    g.stroke()
  }
  const style = getComputedStyle(el),
    ink = style.color
  for (const { n, b } of walls) {
    const a = (w + h) / scale
    line(
      [-a, a].map((t) => [n[0] * b + n[1] * t, n[1] * b - n[0] * t]),
      ink,
      2,
    )
  }
  if (channel(p)) {
    for (const r of rays.slice().reverse())
      if (p.reflect) line(r.points, r.order === 1 ? '#db8658' : '#aa83bd99', 1.5)
    line([source, ear], '#419f9b', 2)
  }
  g.fillStyle = ink
  g.font = '12px system-ui'
  for (const [q, name] of [
    [source, 'Source'],
    [ear, 'Ear'],
  ]) {
    const x = w / 2 + q[0] * scale
    g.beginPath()
    g.arc(x, h / 2, 4, 0, Math.PI * 2)
    g.fill()
    g.textAlign = q === ear ? 'left' : 'right'
    g.fillText(name, x + (q === ear ? 8 : -8), h / 2 + 4)
  }
}
function analysis() {
  const f = probe(),
    c = channel(p),
    ref = path(c, p.range, f)
  $('readHz').value = fmt(f, 0) + ' Hz'
  const metrics = [
    ['Speed', ref?.speed, 'm/s'],
    ['Travel time', ref?.time * 1000, 'ms'],
    ['Wavelength', ref?.wavelength, 'm'],
    ['Direct loss', ref?.loss, 'dB'],
  ]
  $('metrics').innerHTML = metrics
    .map(
      ([name, x, unit]) =>
        '<div><span>' +
        name +
        '</span><b>' +
        (ref ? fmt(x, x < 1 ? 4 : 2) : '—') +
        '</b> <small>' +
        unit +
        '</small></div>',
    )
    .join('')
  for (const key of ['atlas', 'log', 'rays']) $(key).setAttribute('aria-pressed', key === view)
  $('diagram').hidden = view !== 'rays'
  $('rows').replaceChildren()
  function headers(...items) {
    $('head').innerHTML = '<tr>' + items.map((v) => '<th>' + v + '</th>').join('') + '</tr>'
  }
  function row(items, selected = false) {
    const tr = document.createElement('tr')
    if (selected) tr.className = 'selected'
    for (const item of items) {
      const cell = tr.insertCell()
      cell.append(item)
    }
    $('rows').append(tr)
  }
  if (view === 'atlas') {
    $('detail').textContent =
      'Same distance and probe frequency. Other media use their reference settings. Select a row to switch.'
    headers('Medium', 'Speed', 'Arrival', 'Spreading', 'Absorption', 'Total loss')
    for (const [id, m] of Object.entries(media)) {
      const a = path(id === p.medium ? c : channel(defaults(id)), p.range, f)
      row(
        [
          button(m.name, () => medium(id)),
          ...(a
            ? [fmt(a.speed) + ' m/s', time(a.time), db(a.spread), db(a.absorption), db(a.loss)]
            : ['—', 'No arrival', '—', '—', '—']),
        ],
        id === p.medium,
      )
    }
  } else if (view === 'log') {
    $('detail').textContent =
      p.source === 'nature'
        ? 'Layers share one stereo path. Times mark calls or the start of each environmental track. Frequencies are representative.'
        : 'Select a time to seek. Direct loss uses each event’s representative frequency.'
    headers('Event', 'Frequency', 'Range', 'Emission', 'Arrival', 'Loss')
    const events = take?.log || []
    if (p.source === 'thunder' && events.length && c) {
      const arrivals = events.map((e) => e.arrival)
      const first = Math.min(...arrivals), last = Math.max(...arrivals)
      $('detail').textContent = 'One flash at ' + time(events[0].start) + ' · First sound ' +
        time(first) + ' · Last segment ' + time(last) + ' · Roll spans ' + time(last - first)
    }
    for (const e of events)
      row([
        e.label,
        fmt(e.hz, 0) + ' Hz',
        fmt(e.distance) + ' m',
        button(time(e.start), () => seek(e.start)),
        e.arrival == null ? '—' : button(time(e.arrival), () => seek(e.arrival)),
        e.lossDB == null ? '—' : db(e.lossDB),
      ])
  } else {
    const rays = reflections(p, c)
    $('detail').textContent = !c
      ? 'Vacuum carries no sound.'
      : !p.echo
        ? 'Choose a reflection preset to trace returns.'
        : rays.length +
          ' returns · direct path in teal, first reflections in amber. Delays use 1 kHz. Gain is relative to the direct low band.'
    diagram()
    headers('Return', 'Bounces', 'Length', 'Extra delay', 'Gain', 'Treble loss')
    rays.forEach((r, i) =>
      row([
        String(i + 1),
        String(r.order),
        fmt(r.length) + ' m',
        time(r.delay),
        db(20 * Math.log10(Math.max(1e-30, r.gain))),
        db(p.damping * r.order),
      ]),
    )
  }
}
for (const key of ['atlas', 'log', 'rays'])
  $(key).onclick = () => {
    view = key
    analysis()
  }
$('hz').oninput = analysis
window.addEventListener('resize', diagram)
window.addEventListener('themechange', diagram)
function download(data, type, ext) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([data], { type }))
  link.download = [STUDY, p.source, p.medium, p.seed].join('-') + ext
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 2000)
}
$('audio').onclick = () =>
  download(
    wav(wet ? take.listener : take.source, wet ? match() : 1),
    'audio/wav',
    wet ? '-listener.wav' : '-source.wav',
  )
$('save').onclick = () =>
  download(
    JSON.stringify(
      {
        study: STUDY,
        version: 1,
        parameters: p,
        probe: +$('hz').value,
        monitor: { wet, match: $('match').checked },
        events: take.log,
        reflections: take.rays,
      },
      null,
      2,
    ),
    'application/json',
    '.json',
  )
$('open').onclick = () => $('file').click()
$('file').onchange = async (e) => {
  try {
    const file = e.target.files[0]
    if (!file) return
    const data = JSON.parse(await file.text())
    p = loadRecipe(data, STUDY, sources)
    wet = data.monitor?.wet !== false
    $('match').checked = data.monitor?.match !== false
    $('hz').value = data.probe || 55
    controls()
    schedule()
  } catch (err) {
    status(err.message)
  } finally {
    e.target.value = ''
  }
}
$('guide').onclick = $('notesLink').onclick = () => $('notes').showModal()
controls()
schedule()
