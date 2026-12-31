import { createFlow } from './flow.js'
import { direction, weather, siteCount } from './weather.js'
import { globe } from './globe.js'

const $ = (id) => document.getElementById(id)
const modes = ['analytic', 'fluid']
const notes = {
  cloud: 'The globe estimates cover from moisture and lift. The ring marks the nearest fixed parcel site.',
  front: 'Red follows sharp temperature fronts. Green shows lift and blue shows humidity.',
  kind: 'Teal favors layers and gold favors towers. The parcel readouts give the actual cloud types.',
}
const longitude = () => (+$('lon').value * Math.PI) / 180
let frame,
  settingsKey,
  offset = 0,
  playing = false,
  request,
  timer,
  selected = {}
const frames = {}
function draw() {
  const settings = {
    seed: +$('seed').value,
    humidity: +$('humidity').value,
    temperature: +$('temperature').value,
    pressure: $('air').checked ? 1000 : 0,
    lift: +$('lift').value,
    shear: +$('shear').value,
    projectionPct: +$('projectionPct').value,
    eddyPct: +$('eddyPct').value,
  }
  const key = JSON.stringify(settings)
  if (key !== settingsKey) {
    frame = createFlow(settings)
    settingsKey = key
    for (const mode of modes) delete frames[mode]
  }
  const tick = offset + +$('tick').value,
    layer = $('layer').value,
    lon = longitude(),
    id = +$('site').value
  $('day').value = tick + ' · ' + tick / 8 + ' d'
  $('degrees').value = $('lon').value + '°'
  $('moist').value = settings.humidity + '%'
  $('temp').value = settings.temperature + ' °C'
  $('ascent').value = settings.lift + '×'
  $('gradient').value = settings.shear + '×'
  $('projection').value = settings.projectionPct + '%'
  $('eddies').value = settings.eddyPct + '%'
  $('projectionPct').disabled = $('eddyPct').disabled = !settings.pressure
  $('index').value = id
  $('note').textContent = notes[layer]
  for (const mode of modes) {
    const box = $(mode),
      canvas = box.querySelector('canvas')
    if (frames[mode]?.tick !== tick) {
      const field = frame(mode, tick)
      frames[mode] = { field, tick, sites: weather(field).sites() }
    }
    const { field, sites } = frames[mode]
    const n = playing ? 252 : 540
    canvas.width = canvas.height = n
    const ctx = canvas.getContext('2d')
    ctx.putImageData(new ImageData(globe(field, n, lon, layer), n, n), 0, 0)
    const site = (selected[mode] = sites[id]),
      {
        local,
        xyz: [x, y, z],
      } = site
    const visible = x * Math.cos(lon) + z * Math.sin(lon) > 0
    if (visible) {
      ctx.beginPath()
      ctx.arc(
        n * (0.5 + 0.473 * (z * Math.cos(lon) - x * Math.sin(lon))),
        n * (0.5 - 0.473 * y),
        n * 0.014,
        0,
        Math.PI * 2,
      )
      ctx.lineWidth = n * 0.008
      ctx.strokeStyle = '#041118'
      ctx.stroke()
      ctx.lineWidth = n * 0.004
      ctx.strokeStyle = '#75ffdc'
      ctx.stroke()
    }
    box.querySelector('strong').textContent = sites.filter((s) => s.recipe).length + ' cloudy'
    box.querySelector('b').textContent = '#' + id + ' · ' + site.kind + (visible ? '' : ' · far side')
    box.querySelector('button').disabled = !site.recipe
    box.querySelector('p').textContent = !settings.pressure
      ? 'No atmosphere'
      : local.temp.toFixed(1) +
        ' °C · ' +
        Math.round(local.rh) +
        '% RH · ' +
        local.lift.toFixed(2) +
        ' km lift · ' +
        local.shear.toFixed(1) +
        ' m/s/km shear'
  }
  if (playing)
    timer = setTimeout(() => {
      if (+$('tick').value === 2048) {
        offset += 2048
        $('tick').value = 0
      }
      $('tick').value = +$('tick').value + 1
      draw()
    }, 90)
}
function refresh() {
  clearTimeout(timer)
  cancelAnimationFrame(request)
  playing = false
  $('play').textContent = 'Play'
  if ($('seed').reportValidity()) request = requestAnimationFrame(draw)
}
$('play').onclick = () => {
  if (playing) return refresh()
  if (!$('seed').reportValidity()) return
  cancelAnimationFrame(request)
  playing = true
  $('play').textContent = 'Pause'
  draw()
}
$('jump').onclick = () => {
  offset += 1000000
  refresh()
}
$('reset').onclick = (e) => {
  e.preventDefault()
  for (const i of document.querySelectorAll('input')) {
    i.value = i.defaultValue
    i.checked = i.defaultChecked
  }
  $('layer').selectedIndex = 0
  offset = 0
  refresh()
}
for (const el of document.querySelectorAll('input,select')) el.oninput = refresh
for (const [key, label] of [
  ['projectionPct', 'projection'],
  ['eddyPct', 'eddies'],
]) {
  $(key).oninput = () => ($(label).value = $(key).value + '%')
  $(key).onchange = refresh
}
for (const mode of modes) {
  const box = $(mode)
  box.querySelector('canvas').onclick = (e) => {
    const b = e.target.getBoundingClientRect(),
      a = longitude()
    const u = ((e.clientX - b.left) / b.width - 0.5) / 0.473,
      y = (0.5 - (e.clientY - b.top) / b.height) / 0.473
    if (u * u + y * y > 1) return
    const v = Math.sqrt(1 - u * u - y * y),
      x = v * Math.cos(a) - u * Math.sin(a),
      z = v * Math.sin(a) + u * Math.cos(a)
    let best = -1
    for (let id = 0; id < siteCount; id++) {
      const [i, j, k] = direction(id),
        dot = i * x + j * y + k * z
      if (dot > best) {
        best = dot
        $('site').value = id
      }
    }
    refresh()
  }
  box.querySelector('button').onclick = () => {
    const { recipe, id } = selected[mode]
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(recipe)], { type: 'application/json' }))
    a.download = mode + '-site-' + id + '.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
}
draw()
