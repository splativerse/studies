import { showClaims } from './claims.js'
import { materials } from '../../materials/ui.js'
import { cover, groundPlan } from './ground.js'
import { arrangement, collection } from './surfaces.js'
import { $, button, save, facts, fmt } from '../../atlas/ui.js'
import { thumbnail } from '../../plantae/src/render.js'
import { climates } from './climate.js'
import { profileFile, geology, habitats, initial, references, settings, survey, transect } from './model.js'

const families = { A: 'Tropical', B: 'Dry', C: 'Temperate', D: 'Continental', E: 'Polar' }
const colors = [
  '#24765a',
  '#4ea06e',
  '#a4bb54',
  '#db9140',
  '#c67444',
  '#d8af51',
  '#b69d6b',
  '#bd8040',
  '#b7a849',
  '#9eaa64',
  '#8aac69',
  '#68934e',
  '#54976f',
  '#2d9069',
  '#268379',
  '#58a696',
  '#756876',
  '#9b7c85',
  '#9b889f',
  '#6f6786',
  '#6c96a3',
  '#568290',
  '#527690',
  '#3c6092',
  '#648a9e',
  '#4f86b5',
  '#465d93',
  '#454e74',
  '#928fc4',
  '#b4cfdf',
]
const codes = Object.keys(climates)
const paint = (code) => colors[codes.indexOf(code)]
const name = (code) => code + ' · ' + climates[code].name
const percent = (x) => (x > 0 && x < 0.001 ? '<0.1%' : +(100 * x).toFixed(1) + '%')
const paths = {
  Prairie: ['BSk', 'Cfb', 27],
  'Forest edge': ['Cfb', 'Dfc', 35],
  'Drying savanna': ['Af', 'BWh', 68],
  'Rain shadow': ['Csb', 'BSk', 65],
  Treeline: ['Dfc', 'ET', 45],
  'Ice margin': ['ET', 'EF', 40],
}
const profiles = references()
let state = { ...initial },
  result,
  gradient,
  key,
  revision = 0,
  timer
for (const name of geology) $('geology').append(new Option(name, name))
let replant
for (const [k, output] of Object.entries({
  density: 'densityValue',
  grassDensity: 'grassValue',
  flowerDensity: 'flowerValue',
})) {
  $(k).oninput = () => ($(output).textContent = $(k).value + '%')
  $(k).onchange = () => {
    state[k] = +$(k).value
    $(output).textContent = state[k] + '%'
    result.settings[k] = state[k]
    if ($('pbr').open) replant()
  }
}
for (const k of ['geology', 'stones'])
  $(k).onchange = () => {
    state[k] = k === 'geology' ? $(k).value : +$(k).value
    refresh()
    if ($('pbr').open) openGround()
  }
$('stones').oninput = () => ($('stonesValue').textContent = $('stones').value + ' / 100')
for (const h of habitats) $('habitat').append(new Option(h, h))
$('habitat').onchange = () => {
  state.habitat = $('habitat').value
  refresh()
}
for (const b of $('prairie').querySelectorAll('button'))
  b.onclick = () => {
    state.position = +b.value
    refresh()
  }
for (const id of ['from', 'to']) {
  for (const [group, label] of Object.entries(families)) {
    const opt = document.createElement('optgroup')
    opt.label = label
    for (const code of codes.filter((c) => c[0] === group)) opt.append(new Option(name(code), code))
    $(id).append(opt)
  }
  $(id).onchange = () => {
    state[id] = $(id).value
    state.position = id === 'from' ? 0 : 100
    refresh()
  }
}
for (const [label, [from, to, position]] of Object.entries(paths)) {
  $('presets').append(
    button(label, () => {
      Object.assign(state, {
        from,
        to,
        position,
        spread: 55,
        geology: 'Site estimate',
        stones: 50,
        habitat: label === 'Prairie' ? 'Grassland' : 'Reference',
      })
      refresh()
    }),
  )
}
for (const id of ['position', 'spread', 'age', 'gravity']) {
  $(id).oninput = () => {
    state[id] = +$(id).value
    refresh(true)
  }
}
$('seed').onchange = () => {
  if ($('seed').value !== '' && $('seed').validity.valid) state.seed = +$('seed').value
  refresh()
}
$('roll').onclick = () => {
  state.seed = crypto.getRandomValues(new Uint32Array(1))[0]
  refresh()
}
$('guide').onclick = () => $('notes').showModal()
$('save').onclick = () =>
  save('botanist-' + state.seed + '.json', { ...result, materials: collection(result) })
$('exportAll').onclick = () => save('botanist-climates.json', profileFile())
$('open').onclick = () => $('file').click()
$('file').onchange = async () => {
  try {
    const input = JSON.parse(await $('file').files[0].text())
    if (input.study !== 'botanist' || input.version !== 1) throw Error()
    state = settings(input.settings)
    refresh()
  } catch {
    alert('Choose a saved Botanist survey.')
  } finally {
    $('file').value = ''
  }
}
for (const env of profiles) {
  const tr = $('profiles').insertRow()
  const b = button(env.code, () => {
    Object.assign(state, { from: env.code, habitat: 'Reference', position: 0, spread: 0 })
    if (env.code === 'EF') Object.assign(state, { geology: 'Site estimate', stones: 50 })
    refresh()
    $('controls').scrollIntoView({ block: 'start' })
  })
  b.title = env.name
  tr.insertCell().append(b)
  for (const v of [
    fmt(env.annualTemperatureC),
    fmt(env.annualPrecipitationMm),
    env.soil,
    env.soilWaterFraction === null ? '—' : percent(env.soilWaterFraction),
    fmt(env.pressureKPa),
    fmt(env.surfaceSolarWm2),
    fmt(env.thermalEmissionWm2),
    env.growthForms.map((f) => f.name).join(', ') || 'Rock lichen on exposed outcrops',
  ])
    tr.insertCell().textContent = v
}
function canvas(id) {
  const c = $(id),
    w = c.clientWidth,
    h = c.clientHeight
  c.width = 2 * w
  c.height = 2 * h
  const g = c.getContext('2d')
  g.scale(2, 2)
  return [g, w, h]
}
function charts() {
  if (!result) return
  const [g, w, h] = canvas('chart')
  const order = [...new Set(gradient.flatMap((col) => col.map((item) => item.code)))]
  const levels = gradient.map(() => 0)
  for (const code of order) {
    const y = gradient.map((col, i) => levels[i] + (col.find((a) => a.code === code)?.weight ?? 0) * h)
    g.fillStyle = paint(code)
    g.beginPath()
    levels.forEach((v, i) => g.lineTo((w * i) / (levels.length - 1), v))
    for (let i = y.length - 1; i >= 0; i--) g.lineTo((w * i) / (y.length - 1), y[i] + 0.4)
    g.fill()
    levels.splice(0, levels.length, ...y)
  }
  const x = (state.position / 100) * (w - 6) + 3
  g.fillStyle = '#142b32'
  g.fillRect(x - 3, 0, 6, h)
  g.fillStyle = 'white'
  g.fillRect(x - 1, 0, 2, h)
  const [c, a, b] = canvas('weather')
  const env = result.environment
  const temp = env.monthlyTemperatureC,
    rain = env.monthlyPrecipitationMm
  const min = Math.min(...temp, 0) - 2,
    max = Math.max(...temp, 10) + 2
  const y = (t) => 6 + ((max - t) / (max - min)) * (b - 25)
  c.font = '10px monospace'
  c.textAlign = 'center'
  c.beginPath()
  for (let i = 0; i < 12; i++) {
    const mid = ((i + 0.5) * a) / 12
    const bar = (rain[i] / Math.max(50, ...rain)) * (b - 27)
    c.fillStyle = getComputedStyle($('rain')).color
    c.globalAlpha = 0.45
    c.fillRect(mid - a / 34, b - 16 - bar, a / 17, bar)
    c.globalAlpha = 1
    c.fillText('JFMAMJJASOND'[i], mid, b - 2)
    c.lineTo(mid, y(temp[i]))
  }
  c.strokeStyle = getComputedStyle($('temperature')).color
  c.lineWidth = 2
  c.stroke()
}
window.addEventListener('themechange', charts)
window.addEventListener('resize', charts)
function move(event) {
  const r = $('chart').getBoundingClientRect()
  state.position = Math.max(0, Math.min(100, Math.round((100 * (event.clientX - r.left)) / r.width)))
  refresh(true)
}
$('chart').onpointerdown = (e) => {
  $('chart').setPointerCapture(e.pointerId)
  move(e)
}
$('chart').onpointermove = (e) => {
  if ($('chart').hasPointerCapture(e.pointerId)) move(e)
}

function handoff({ seed, parameters }) {
  const link = document.querySelector('#study-nav [data-study="plantae"]').href
  return link + '#botanist=' + encodeURIComponent(JSON.stringify({ version: 1, seed, parameters }))
}
function gallery() {
  const token = ++revision
  $('gallery').replaceChildren()
  const list = []
  for (const item of result.plants) {
    const { name, seed, parameters, weight, id, sourceClimate } = item
    const a = document.createElement('a')
    a.href = handoff(item)
    a.target = '_blank'
    a.rel = 'noopener'
    a.title = 'Open in Plantae · ' + Object.keys(item.origins).join(', ')
    const n = result.plots.filter((v) => v.plant?.id === id).length
    a.innerHTML =
      '<div class="pair"><small>' +
      sourceClimate +
      ' · ' +
      n +
      '/32</small><span class="mono">' +
      percent(weight) +
      '</span></div><canvas width="330" height="220"></canvas><strong>' +
      name +
      ' ↗</strong><p>' +
      fmt(parameters.stature) +
      ' m potential · ' +
      parameters.soil +
      '</p>'
    $('gallery').append(a)
    list.push([a.querySelector('canvas'), seed, parameters])
  }
  if (!list.length)
    $('gallery').innerHTML =
      '<div class="empty">Unbroken ice · Choose Site estimate and increase rock cover to expose lichen habitat.</div>'
  function draw() {
    if (token !== revision) return
    const start = performance.now()
    while (list.length) {
      const [c, seed, p] = list.shift()
      try {
        const size = thumbnail(c, seed, p, 0)
        const text = c.parentElement.querySelector('p')
        text.textContent = size + ' · ' + text.textContent
      } catch {
        c.replaceWith('WebGL 2 is needed for a portrait.')
        continue
      }
      if (performance.now() - start > 14) break
    }
    if (list.length) requestAnimationFrame(draw)
  }
  if (list.length) requestAnimationFrame(draw)
}
function refresh(defer = false) {
  for (const k in initial) $(k).value = state[k]
  $('gravity').value = state.gravity ?? 1
  $('gravityValue').textContent = (state.gravity ?? 1) + ' g'
  $('habitat').value = state.habitat ?? 'Reference'
  $('prairie').hidden = !(state.from === 'BSk' && state.to === 'Cfb' && state.habitat === 'Grassland')
  for (const k of ['position', 'spread', 'age']) $(k + 'Value').textContent = state[k] + '%'
  for (const b of $('presets').children) {
    const [a, z] = paths[b.textContent]
    b.setAttribute(
      'aria-pressed',
      a === state.from && z === state.to && (b.textContent !== 'Prairie' || state.habitat === 'Grassland'),
    )
  }
  const next = [state.from, state.to, state.seed, state.spread].join('/')
  if (key !== next) {
    gradient = transect(state)
    key = next
  }
  result = survey(state)
  const geo = cover(result)
  $('grassControl').hidden = state.habitat !== 'Grassland' || !/grass/i.test(result.environment.habitat)
  $('flowerControl').hidden =
    $('grassControl').hidden ||
    !result.plots.slice(0, 25).some(({ plant }) => ['forb', 'annual'].includes(plant?.id))
  $('flowerDensity').value = result.settings.flowerDensity
  $('flowerValue').textContent = result.settings.flowerDensity + '%'
  $('densityControl').hidden = !$('grassControl').hidden || result.bare === 1
  $('density').value = result.settings.density
  $('densityValue').textContent = result.settings.density + '%'
  $('grassDensity').value = result.settings.grassDensity
  $('grassValue').textContent = result.settings.grassDensity + '%'
  $('geology').value = result.settings.geology
  $('stones').value = result.settings.stones
  $('stonesValue').textContent = result.settings.stones + ' / 100'
  $('geologyNote').textContent =
    result.bare === 1
      ? 'Unbroken ice · No exposed rock.'
      : geo.name +
        ' · ' +
        percent(geo.share) +
        ' of the tile. ' +
        (geo.name === 'Nunatak'
          ? 'Rock lichens attach to exposed granite. Set rock cover to zero for bare ice.'
          : 'Changing geology or rock cover reloads the ground mix.')
  const e = result.environment
  $('title').textContent = families[e.code[0]] + ' · ' + name(e.code)
  $('left').textContent = state.from
  $('right').textContent = state.to
  $('key').replaceChildren()
  for (const { code, weight } of result.weights) {
    const chip = document.createElement('span')
    chip.innerHTML = '<i style="background:' + paint(code) + '"></i>' + code + ' ' + percent(weight)
    chip.title = name(code)
    $('key').append(chip)
  }
  $('site').textContent =
    fmt(e.coldestMonthC) +
    ' to ' +
    fmt(e.warmestMonthC) +
    ' °C across monthly means · ' +
    fmt(e.annualPrecipitationMm) +
    ' mm per year' +
    (result.bare ? ' · ' + percent(result.bare) + ' ice' : '')
  $('habitats').textContent = Object.entries(result.habitats)
    .map(([name, w]) => name + ' ' + percent(w))
    .join(' · ')
  for (const b of $('prairie').querySelectorAll('button')) b.ariaPressed = String(e.habitat === b.textContent)
  $('temperature').textContent = fmt(e.annualTemperatureC) + ' °C mean'
  $('rain').textContent = fmt(e.annualPrecipitationMm) + ' mm/yr'
  facts('values', {
    Substrate: e.soil,
    'Soil water': e.soilWaterFraction === null ? '—' : percent(e.soilWaterFraction),
    Elevation: fmt(e.elevationM) + ' m',
    Pressure: fmt(e.pressureKPa) + ' kPa',
    'Solar flux': fmt(e.surfaceSolarWm2) + ' W/m²',
    'Thermal flux': fmt(e.thermalEmissionWm2) + ' W/m²',
    'Months above 5 °C': e.growingMonths,
    'Growing season': e.growingMonths ? fmt(e.growingTemperatureC) + ' °C' : '—',
    'Plantae wetness': e.wetness + '/100',
  })
  $('total').textContent =
    result.plants.length + (result.plants.length === 1 ? ' form' : ' forms') + ' · 32 plots'
  $('draws').replaceChildren()
  for (const { environment, plant } of result.plots) {
    const dot = document.createElement(plant ? 'a' : 'span')
    if (plant) {
      dot.href = handoff(plant)
      dot.target = '_blank'
      dot.rel = 'noopener'
      dot.style.background = paint(environment.code)
      dot.title = plant.name + ' · ' + environment.code
      dot.setAttribute('aria-label', dot.title)
    } else dot.title = 'Permanent ice'
    $('draws').append(dot)
  }
  charts()
  clearTimeout(timer)
  if (defer) timer = setTimeout(gallery, 90)
  else gallery()
}
const example = new Map([
  ['#woodland', ['Cfb', 'Woodland']],
  ['#shrubland', ['Cfb', 'Shrubland']],
  ['#meadow', ['Cfb', 'Wet meadow']],
  ['#desert', ['BWh', 'Reference']],
  ['#shortgrass', ['BSk', 'Grassland']],
]).get(location.hash)
if (example) {
  const [from, habitat] = example
  Object.assign(state, { from, to: 'Cfb', position: 0, habitat, spread: from === 'BSk' ? 55 : 0 })
  refresh()
} else if (location.hash === '#prairie') $('presets').firstElementChild.click()
else refresh()

const showTextures = materials()
function openGround() {
  replant = showTextures(
    collection(result),
    state.seed,
    (Group, bed) => {
      showClaims($('claims'), bed.layout, result)
      return arrangement(result, Group, bed)
    },
    $('geologyControls'),
    (bed, seed) => groundPlan(result, bed, seed),
  )
}
$('textures').onclick = openGround
$('bloom').onclick = () => {
  Object.assign(state, {
    ...settings(initial),
    from: 'BSk',
    to: 'Cfb',
    position: 27,
    habitat: 'Grassland',
    seed: 414,
    geology: 'Site estimate',
    stones: 50,
    grassDensity: 130,
    flowerDensity: 140,
  })
  refresh()
  openGround()
}
if (location.hash === '#prairie-bloom') $('bloom').click()
$('beach').onclick = () => {
  Object.assign(state, {
    from: 'Af',
    to: 'Am',
    position: 15,
    spread: 18,
    habitat: 'Palm grove',
    geology: 'Black sand',
    stones: 50,
  })
  refresh()
  openGround()
}
$('nunatak').onclick = () => {
  Object.assign(state, {
    from: 'EF',
    to: 'ET',
    position: 0,
    spread: 0,
    habitat: 'Reference',
    geology: 'Site estimate',
    stones: 50,
  })
  refresh()
  openGround()
}
if (location.hash === '#nunatak') $('nunatak').click()
if (example) openGround()
if (location.hash === '#beach') $('beach').click()
if (location.hash === '#textures') $('textures').click()
