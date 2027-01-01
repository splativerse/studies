import { planetTool, readPlanet } from './format.js'
import { unzlibSync } from 'three/addons/libs/fflate.module.js'
import { labPreset } from './catalogue.js'
import { lab } from './lab.js'
import { snowExample } from './snow-chart.js'
import { snowView } from './snow-view.js'
import { terrainPoint } from './view.js'
import { isChannel, layerNames, legend, reading } from './layers.js'
import { surfaceFamilies, varySurface } from './histories.js'
import { landformDefaults, landformControls, landformLimit } from './landforms.js'
import { depositDefaults, depositModes, precipitation } from './deposits.js'
import { markers, inspector } from './storm-view.js'
import { stormDefaults } from './storms.js'
import { waveDefaults } from './waves.js'
import { arrows, seaProfiles } from './sea-view.js'
import { view, rotate, project } from './view.js'
import {
  experiment,
  worlds,
  preset,
  media,
  vary,
  varyPlanet,
  planetLimits,
  planetDefaults,
  flowDefaults,
} from './model.js'
import { masks, trail } from './ventus.js'
import { vista, display } from './deck.js'
import { render } from './render.js'
import { splatPacket } from './splats.js'
import { packet } from './packet.js'
import { circulationLimits, jets, systems, tradeEdge } from '../../atmos/src/flow.js'
import { direction } from '../../atmos/src/weather.js'
import { cloud } from '../../atmos/src/volume.js'
import { decks } from '../../atmos/src/decks.js'

const $ = (id) => document.getElementById(id)
const views = {
  cloud: 'Weather',
  precipitation: 'Precipitation',
  deposits: 'Snow and ice',
  placement: 'Snow and frost · 90 m',
  deck: 'Between decks',
  wind: 'Wind trails',
  pressure: 'Pressure and storms',
  current: 'Liquid currents',
  waves: 'Wind sea and swell',
  front: 'Fronts',
  supply: 'Surface response',
  surface: 'Base globe',
  upper: 'Upper veil',
}
const notes = {
  deposits:
    'White shows seasonal snow, light blue shows snow that survives the year and turquoise shows floating ice. Switch to Weather to see how the air responds.',
  precipitation:
    'Green shows rain and white shows snowfall. Brighter colors indicate higher estimated delivery at the surface.',
  pressure:
    'A shows estimated pressure anomalies. Blue marks lows and amber marks highs. B shows pressure gradient, brightest where pressure changes fastest. Pick a marker to follow its track.',
  waves:
    'Amber shows local wind waves, turquoise incoming swell. Brighter seas have greater significant wave height (Hs). Arrows follow net swell power. Ice is pale and land is grey.',
  cloud: 'Estimated cover above the surface. Counts come from 512 Atmos parcels across the entire sphere.',
  current:
    'Cyan shows faster currents. White trails trace twelve days at the current velocity. Ice and shores interrupt flow.',
  wind: 'Gold flows east and blue flows west. White trails follow local wind over a fixed snapshot.',
  front: 'Red marks fronts, green shows lift and blue shows humidity.',
  supply:
    'Blue shows moisture arriving from liquid, green marks windward slopes and red marks descending air.',
  surface:
    'Surface and belt colors are illustrative. Switch to Geologist for local elevations on solid worlds.',
  upper: 'Only lofted moisture is visible above the base globe. White trails follow the upper wind.',
}
const options = (el, values) => {
  for (const [key, label] of Object.entries(values)) el.add(new Option(label, key))
}
options($('layer'), views)
const geologyLayers = document.createElement('optgroup')
geologyLayers.label = 'Geologist · terrain'
for (const [id, name] of Object.entries(layerNames)) geologyLayers.append(new Option(name, id))
$('layer').append(geologyLayers)
Object.assign(views, layerNames)
const zoom = $('magnification')
for (const k of [1, 2, 4, 8, 16, 32, 64]) zoom.add(new Option(k + '×', k))
zoom.onchange = () => {
  stop()
  draw()
}
const controls = ['layer', 'site', 'tick', 'longitude']
function control(section, id, title, range, step, unit = '') {
  const label = document.createElement('label')
  label.textContent = title
  const slider = Array.isArray(range)
  const el = document.createElement(slider ? 'input' : 'select')
  el.id = id
  controls.push(id)
  if (slider) {
    el.type = step ? 'range' : 'number'
    el.min = range[0]
    el.max = range[1]
    el.step = step || 1
    el.required = true
    if (step) el.dataset.unit = unit
  } else options(el, range)
  label.append(el)
  if (step) label.append(document.createElement('output'))
  $(section).append(label)
}
const uint = [0, 4294967295]
$('longitude').step = 0.0001
control('world', 'latitude', 'Tilt', [-180, 180], 0.0001, '°')
control('world', 'latitudeB', 'B · tilt', [-180, 180], 0.0001, '°')
control('world', 'longitudeB', 'B · longitude', [-180, 180], 0.0001, '°')
control('world', 'medium', 'Atmosphere', media)
control('world', 'radiusKm', 'Radius (km)', circulationLimits.radiusKm, 1)
control('world', 'gravity', 'Gravity (m/s²)', [1, 35], 0.01)
control('world', 'launchHpa', 'Pressure (hPa)', [0, 30000], 1)
control('world', 'ovalChance', 'Persistent storms', [0, 100], 1, '%')
control('world', 'ovalRate', 'Oval spin', circulationLimits.ovalRate, 0.5, '°/h')
$('ovalRate').title = 'Positive for anticyclones, negative for cyclones. Zero stops the forced turn.'
control('world', 'chemistrySeed', 'Chemistry seed', uint)
control('world', 'mixing', 'Band mixing', [0, 1.5], 0.05, '×')
control('world', 'bandContrast', 'Band contrast', [0, 100], 1, '%')
control('world', 'cloudTint', 'Cloud tint', [0, 100], 1, '%')
control('world', 'dayHours', 'Rotation (h)', [2, 1000], 1)
function bounds(el, range) {
  if (range) for (const key of ['min', 'max', 'step']) el[key] = range[key]
}
control('depositControls', 'deposits', 'Deposits', depositModes)
control('depositControls', 'depositSeed', 'Deposit seed', uint)
control('depositControls', 'insolation', 'Stellar heating', [60, 140], 1, '%')
control('depositControls', 'axialTilt', 'Axial tilt', [0, 90], 1, '°')
control('depositControls', 'yearDays', 'Year (days)', [40, 2000])
control('stormControls', 'cyclone', 'Forced low #', [0, 24], 1)
control('stormControls', 'arms', 'Spiral arms', [0, 6], 1)
control('stormControls', 'dropPct', 'Pressure drop', [0, 12], 0.1, '%')
control('stormControls', 'eyePct', 'Eye diameter', [0.1, 0.9], 0.05, '%')
control('stormControls', 'wallPct', 'Wind radius', [0.5, 1.5], 0.05, '%')
control('terrain', 'geology', 'Geology', {
  orbis: 'Orbis',
  plates: 'Plates and erosion',
  volcanic: 'Plates and volcanoes',
})
control('terrain', 'detailPct', 'Diffusion detail', [0, 100], 1, '%')
$('detailPct').title =
  'Remix inland relief from the cached prediction on the current plates. Zero restores procedural detail.'
control('terrain', 'landSeed', 'Terrain seed', uint)
control('terrain', 'surfaceFamily', 'Surface family', surfaceFamilies)
const reroll = document.createElement('button')
reroll.id = 'rerollSurface'
reroll.textContent = 'Reroll surface · keep plates'
reroll.onclick = () => choose(varySurface(p, (p.featureSeed + 1) >>> 0))
$('terrain').append(reroll)
control('terrain', 'coverage', 'Liquid coverage', [0, 100], 1, '%')
control('terrain', 'peakKm', 'Peak relief', [0, 10], 0.1, ' km')
for (const [id, title] of Object.entries(landformControls))
  control('process', id, title, [0, landformLimit(id)], 1, '%')
control('process', 'featureSeed', 'Feature seed', uint)
control('terrain', 'currentPct', 'Wind to liquid', [0, 5], 0.1, '%')
control('terrain', 'left', 'A · surface', masks)
control('terrain', 'right', 'B · surface', masks)
control('waveControls', 'surfaceWind', 'Wind fraction', [0, 100], 1, '%')
control('waveControls', 'shelter', 'B · local shelter', [0, 100], 1, '%')
control('waveControls', 'swellPct', 'Swell input', [0, 100], 1, '%')
control('waveControls', 'waveDepth', 'Basin depth', [1, 100], 1, ' m')
control('waveControls', 'shelf', 'Shelf depth loss', [0, 98], 1, '%')
control('lower', 'mode', 'Flow model', { fluid: 'Forced fluid', analytic: 'Analytic' })
control('lower', 'projectionPct', 'Wind projection', circulationLimits.projectionPct, 1, '%')
$('projectionPct').title =
  'Fraction of the filtered, incompressible wind mixed in each fluid step. Zero preserves local compression.'
control('lower', 'eddyPct', 'Fine eddies', circulationLimits.eddyPct, 1, '%')
$('eddyPct').title =
  'Follow rotating currents upstream for cloud formation. On giants this blends into the polar decks.'
control('lower', 'seed', 'Weather seed', uint)
control('lower', 'jets', 'Jets', jets)
control('lower', 'counterflow', 'Counterflow', circulationLimits.counterflow, 0.05, '×')
control('lower', 'ringExchange', 'Ring exchange', [0, 1], 0.05, '×')
control('lower', 'systems', 'Storms', systems)
for (const [id, label] of Object.entries({
  bands: 'Band frequency',
  jet: 'Zonal wind',
  eddies: 'Vortices',
  vortexCore: 'Vortex core',
  spin: 'Vortex spin',
  inflow: 'Inflow',
  drift: 'System drift',
})) {
  control(
    'lower',
    id,
    label,
    circulationLimits[id],
    id === 'eddies' ? 1 : id === 'spin' ? 0.01 : 0.05,
    id === 'eddies' ? '' : '×',
  )
}
control('polarControls', 'exchange', 'Equator exchange', [0, 1], 0.05, '×')
control('polarControls', 'polar', 'Polar vortex', [0, 2], 0.05, '×')
control('polarControls', 'lobes', 'Jet lobes', [0, 8], 1)
control('polarControls', 'crown', 'Polar satellites', [0, 8], 1)
control('lower', 'humidity', 'Humidity', [0, 100], 1, '%')
control('lower', 'temperature', 'Thermal offset', [-5, 38], 1)
control('lower', 'lift', 'Ascent', [0, 2], 0.05, '×')
control('lower', 'shear', 'Shear', [0, 2], 0.05, '×')
control('upper', 'layers', 'Layers', [1, 2], 1)
control('upper', 'coupling', 'Transfer', [0, 1], 0.05, '×')
control('upper', 'upperMS', 'Upper east offset', [-180, 180], 1, ' m/s')
const flightControls = [
  ['flight', 'Flight time', [0, 120], 0.5, ' s'],
  ['altitude', 'Relative height', [-600, 10], 1, ' km'],
  ['pitch', 'Look up / down', [-75, 65], 1, '°'],
  ['heading', 'Heading', [-180, 180], 1, '°'],
  ['gaps', 'Openings', [0, 100], 1, '%'],
  ['opacity', 'Gas optical depth', [0.05, 2], 0.01],
  ['elevation', 'Sun elevation', [5, 90], 1, '°'],
  ['exposure', 'Display gain', [-5, 12], 0.5, ' EV'],
  ['night', 'Night level (−log₁₀)', [2, 7], 0.5],
  ['lightning', 'Lightning', { off: 'Off', on: 'On' }],
]
for (const args of flightControls) control('flightControls', ...args)
const flightKeys = flightControls.map((a) => a[0])
const names = ['left', 'right']
// Denser tracers reveal tight cores without changing physical site IDs.
const tracers = Array.from({ length: 1536 }, (_, i) => ({ xyz: direction(i, 1536) }))
for (const id of names) {
  $('pair').insertAdjacentHTML(
    'beforeend',
    '<div><canvas id="' + id + 'Disc"></canvas><strong></strong><small></small></div>',
  )
  $('values').insertAdjacentHTML(
    'beforeend',
    '<div class="details"><canvas aria-label="Side projection of cloud extinction"></canvas><strong></strong><div></div><button id="' +
      id +
      'Site">Atmos JSON</button></div>',
  )
}
let p,
  model,
  pair,
  key,
  timer,
  phase = 0
const number = (id) => $(id).tagName === 'INPUT'
function sync() {
  $('tiles').hidden = Object.hasOwn(decks, p.medium)
  $('tiles').href = 'tiles.html#' + encodeURIComponent(JSON.stringify(p))
  const gas = Object.hasOwn(decks, p.medium),
    bare = p.medium === 'none'
  $('detail').disabled = gas
  $('detail').title = gas ? 'Gas giants have no solid ground' : 'Explore terrain tiles'
  $('openPoint').hidden = gas || !$('geologist').hidden
  $('conditions').hidden = gas
  $('geometry').hidden = gas || p.geology === 'orbis'
  geologyLayers.disabled = geologyLayers.hidden = gas || p.geology === 'orbis'
  if (geologyLayers.disabled && isChannel(p.layer)) $('layer').value = p.layer = 'surface'
  reroll.hidden = gas
  $('surfaceFamily').parentNode.hidden = gas
  const limits = planetLimits(p.medium)
  for (const id of controls) {
    const el = $(id)
    bounds(el, limits[id])
    el.value = p[id]
    if (id === 'detailPct' || Object.hasOwn(landformDefaults, id))
      el.parentNode.hidden = gas || p.geology === 'orbis'
    el.disabled =
      (id === 'detailPct' && (gas || p.geology === 'orbis' || !p.peakKm)) ||
      (Object.hasOwn(landformDefaults, id) &&
        (gas ||
          p.geology === 'orbis' ||
          (['provincePct', 'shieldPct', 'ventVariety', 'resurfacePct'].includes(id) &&
            p.geology !== 'volcanic') ||
          ((bare || !p.coverage || p.coverage === 100) && ['marginPct', 'gorgePct'].includes(id)))) ||
      (id !== 'deposits' && Object.hasOwn(depositDefaults, id) && p.deposits === 'off') ||
      (id === 'projectionPct' && !gas && p.mode === 'analytic') ||
      (id === 'counterflow' && p.jets !== 'trades') ||
      (id === 'bands' && p.jets === 'trades' && !gas) ||
      (id === 'ringExchange' && p.jets !== 'rings') ||
      (!gas &&
        ['ovalChance', 'ovalRate', 'chemistrySeed', 'mixing', 'bandContrast', 'cloudTint'].includes(id)) ||
      (gas &&
        ['mode', 'geology', 'landSeed', 'coverage', 'peakKm', 'currentPct', 'left', 'right'].includes(id)) ||
      (bare &&
        ['coverage', 'currentPct', 'left', 'right', 'launchHpa', 'dayHours', 'gravity'].includes(id)) ||
      (p.layers === 1 && ['coupling', 'upperMS'].includes(id))
    if (el.dataset.unit !== undefined) el.nextElementSibling.value = p[id] + el.dataset.unit
  }
  if (!p.arms) $('arms').nextElementSibling.value = 'Auto'
  const base = decks[p.medium]?.params.temp ?? (p.medium === 'methane' ? 94 : 21)
  const cold = ['methane', 'uranus', 'neptune'].includes(p.medium)
  $('temperature').parentNode.firstChild.nodeValue = 'Reference air'
  $('temperature').nextElementSibling.value =
    +(base + (p.temperature - 21) * (cold ? 0.18 : 1)).toFixed(1) + (cold ? ' K' : ' °C')
  $('polarControls').hidden = $('lower').hidden = $('upper').hidden = bare
  $('layer').querySelector('[value=deck]').disabled = !gas
  for (const key of ['precipitation', 'deposits', 'placement'])
    $('layer').querySelector('[value=' + key + ']').disabled = gas || bare
  $('layer').querySelector('[value=waves]').disabled = gas || bare
  $('layer').querySelector('[value=current]').disabled = gas || bare
  $('layer').querySelector('[value=supply]').disabled = gas || bare
  $('layer').querySelector('[value=upper]').disabled = bare || p.layers === 1
  for (const id of ['front', 'wind', 'pressure'])
    $('layer').querySelector('[value=' + id + ']').disabled = bare
  if ($('layer').selectedOptions[0]?.disabled) $('layer').value = p.layer = 'cloud'
  const flying = p.layer === 'deck'
  const placement = p.layer === 'placement'
  $('snowView').hidden = $('snowZip').hidden = !placement
  $('play').disabled = placement
  $('picture').hidden = placement
  $('splats').disabled = placement
  $('snowLocal').hidden = placement
  const pressure = p.layer === 'pressure'
  $('depositControls').hidden = gas || bare
  $('quarter').hidden = gas || bare || p.deposits === 'off'
  $('stormControls').hidden = !pressure
  $('values').hidden = $('inspector').parentNode.hidden = pressure || placement
  $('stormView').hidden = !pressure
  $('splats').hidden = bare || placement
  for (const panel of $('values').children) {
    panel.querySelector('canvas').hidden = bare
    panel.querySelector('button').hidden = bare
  }
  $('cameras').firstChild.textContent = pressure
    ? 'Drag to rotate · Tap a system'
    : 'Drag to rotate · Tap to inspect'
  $('waveControls').hidden = p.layer !== 'waves'
  $('shelterTest').disabled = bare || gas || p.right === 'dry' || !p.coverage
  $('inspector').textContent = bare
    ? 'Ground survey'
    : p.layer === 'waves'
      ? 'Wave inspector · common height scale'
      : 'Parcel inspector · east → · common scale'
  $('pair').hidden = flying || placement
  $('flightView').hidden = $('flightControls').hidden = !flying
  $('longitude').parentNode.hidden = flying || placement
  $('latitude').disabled = flying
  $('latitudeB').disabled = $('longitudeB').disabled = flying || p.linked
  $('latitude').parentNode.firstChild.nodeValue = p.linked ? 'Tilt' : 'A · tilt'
  $('longitude').parentNode.firstChild.nodeValue = p.linked ? 'Longitude' : 'A · longitude'
  $('cameras').hidden = flying || placement
  $('linked').checked = p.linked
  $('angle').value = p.longitude + '°'
  for (const b of $('worlds').children) b.setAttribute('aria-pressed', b.textContent === p.world)
}
function paint(canvas, field, n, longitude, layer, latitude = 0, magnification = 1) {
  canvas.width = canvas.height = n
  const ctx = canvas.getContext('2d')
  ctx.putImageData(new ImageData(render(field, n, longitude, layer, latitude, magnification), n, n), 0, 0)
  return ctx
}
let skyFrame
function flight(quick = false, redisplay = false) {
  const canvas = $('sky')
  if (!redisplay || !skyFrame) skyFrame = vista(pair[1], p, timer || quick ? 170 : 570)
  const { width, height, linear, origin, light } = skyFrame
  const pixels = display(linear, p.exposure)
  canvas.width = width
  canvas.height = height
  canvas.getContext('2d').putImageData(new ImageData(pixels, width, height), 0, 0)
  const depth = origin > p.altitude ? 'Night limit reached' : 'Observer'
  $('lightMeter').textContent =
    depth +
    ' at ' +
    origin.toFixed(1) +
    ' km · Night limit ' +
    light.limit.toFixed(1) +
    ' km · Gas scale height ' +
    light.H.toFixed(1) +
    ' km'
  $('legend').textContent =
    'Site ' +
    p.site +
    ' · Forced fluid · ' +
    ((100 * light.ambient(origin)) / light.incident).toPrecision(3) +
    '% steady light · ' +
    p.flight.toFixed(1) +
    ' s'
}
let selectedSlot
function showPressure(dragging) {
  const field = pair[1].field
  const { events, active } = field.stormMap
  const slot =
    events.find((e) => e.slot === selectedSlot) ??
    active ??
    events.find((e) => e.persistent) ??
    events.find((e) => e.slot === 'V2') ??
    events[0]
  selectedSlot = slot?.slot
  if (!dragging) {
    const select = $('stormPick')
    select.replaceChildren()
    for (const e of events)
      select.add(new Option(e.slot + ' · ' + (e.persistent ? 'persistent ' : '') + e.kind, e.slot))
    select.value = selectedSlot
    inspector(field, slot, !!timer)
  }
  $('summary').textContent =
    events.length +
    ' systems · ' +
    p.launchHpa +
    ' hPa reference · ' +
    (active ? active.slot + ' intensified' : p.cyclone ? 'Selected low inactive on B' : 'Regional forcing')
  $('message').textContent =
    'Illustrative pressure field. Field ZIP includes the tracks and pressure gradients.'
}
$('stormPick').onchange = () => {
  selectedSlot = $('stormPick').value
  choose(p)
}
$('stormDemo').onclick = () => {
  selectedSlot = 'V2'
  choose({
    ...labPreset('Open ocean'),
    layer: 'pressure',
    left: 'warm',
    systems: 'paired',
    cyclone: 2,
    vortexCore: 0.35,
    longitude: 29,
    latitude: -24,
  })
}
function draw(fraction = 0, dragging = null) {
  sync()
  const { longitude, latitude, longitudeB, latitudeB, linked, layer, tick, site, ...settings } = p
  for (const k of flightKeys) delete settings[k]
  const next = JSON.stringify(settings)
  if (next !== key) {
    model = experiment(p)
    key = next
    pair = null
  }
  if (pair?.[0].field.tick !== tick + fraction) pair = model.frame(tick + fraction)
  const gas = !model.terrain,
    bare = p.medium === 'none'
  const changed = pair[0].sites.filter((s, i) => s.kind !== pair[1].sites[i].kind).length
  $('title').textContent = p.world
  $('summary').textContent =
    media[p.medium] +
    ' · ' +
    p.radiusKm.toLocaleString('en-US') +
    ' km radius · ' +
    (bare
      ? 'No circulation'
      : (gas ? 'Matched forcing' : p.mode === 'fluid' ? 'Shared fluid field' : 'Shared analytic field') +
        ' · ' +
        changed +
        ' sites changed type')
  if (pair[1].field.season)
    $('summary').textContent += ' · Day ' + (1 + Math.floor(pair[1].field.season.day)) + ' of ' + p.yearDays
  if (layer === 'placement') {
    $('summary').textContent =
      media[p.medium] +
      ' · ' +
      p.gravity +
      ' m/s² · Tick ' +
      tick +
      (pair[1].field.season ? ' · Day ' + (1 + Math.floor(pair[1].field.season.day)) + ' of ' + p.yearDays : '')
    snow.draw(p, model, pair[1].field)
    return
  }
  if (!bare && p.jets === 'trades')
    $('summary').textContent += ' · Trade belt to ±' + tradeEdge(p).toFixed(1) + '°'
  if (gas) {
    const angle = pair[1].field.belts.angle
    $('summary').textContent +=
      ' · Mixing scale ' +
      Math.round(p.radiusKm * angle).toLocaleString('en-US') +
      ' km (' +
      ((angle * 180) / Math.PI).toFixed(1) +
      '°)'
    const ovals = pair[1].field.ovals
    if (ovals?.length) $('summary').textContent += ' · Persistent ' + ovals.map((e) => e.slot).join(', ')
  }
  if (layer === 'waves')
    $('summary').textContent =
      media[p.medium] + ' · ' + p.radiusKm.toLocaleString('en-US') + ' km radius · up to 48 h swell history'
  $('legend').textContent =
    bare && model.terrain?.layers
      ? (p.shellPct
          ? 'Ice crust · Fracture lines trace grooves between raised banks. '
          : p.basaltPct && p.deepBasinPct
            ? 'Dark plains mark basalt fill. '
            : '') + 'Select a site for its geology or open Geologist to examine a crater.'
      : layer === 'surface' && model.terrain?.layers
        ? !p.coverage
          ? 'Dry ground · Select Geologist for the terrain and impact history.'
          : 'Plate motion shapes the relief. Drainage redistributes sediment before snow and ice form.'
        : bare
          ? 'No atmospheric column. Both views show exposed terrain.'
          : notes[layer]
  const channel = isChannel(layer)
  if (channel) {
    $('legend').textContent = legend(layer)
    $('inspector').textContent = 'Terrain sample'
    for (const panel of $('values').children) {
      panel.querySelector('canvas').hidden = true
      panel.querySelector('button').hidden = true
    }
  }
  $('splats').disabled = layer !== 'deck' && !pair[1].sites[site].recipe
  $('splats').textContent = layer === 'deck' ? 'Deck splats ZIP' : 'B · cloud splats ZIP'
  const drawSea = !dragging && layer === 'waves' && seaProfiles(pair, site)
  if (!channel && !bare && !dragging && layer !== 'waves' && layer !== 'pressure')
    sections(pair.map((side) => side.sites[site].recipe))
  if (layer === 'deck') flight()
  $('message').textContent =
    layer === 'deck'
      ? 'Preview only. Relative height uses the middle cloud deck as zero. Night level 4 means 0.01% of incident light.'
      : 'Drag to rotate. Click or tap to inspect the same parcel on both planets.'
  if (layer === 'waves')
    $('message').textContent = 'Select liquid on either globe. Open Hydros JSON in the Swell lab.'
  if (bare) $('message').textContent = 'Drag to rotate. Tap to inspect a ground site.'
  if (layer === 'pressure') showPressure(dragging)
  pair.forEach(({ field, sites, count }, index) => {
    const id = names[index],
      canvas = $(id + 'Disc'),
      box = canvas.parentNode
    if (dragging && !linked && dragging !== id) return
    const camera = { ...view(p, id), zoom: +zoom.value }
    if (layer !== 'deck') {
      const n = dragging ? 144 : timer ? 210 : 480,
        ctx = paint(
          canvas,
          field,
          n,
          camera.longitude,
          channel && !index ? 'surface' : layer === 'pressure' && index ? 'gradient' : layer,
          camera.latitude,
          +zoom.value,
        )
      ctx.scale(n, n)
      if (layer === 'pressure') {
        markers(ctx, field.stormMap, camera, selectedSlot)
        const title = index ? 'B · Pressure gradient' : 'A · Pressure anomaly'
        box.querySelector('strong').textContent = title
        box.querySelector('small').textContent = index
          ? 'Gradient magnitude · hPa per 100 km'
          : 'Contour spacing · ' + (field.stormMap.baseline / 400).toFixed(2) + ' hPa'
        canvas.setAttribute('aria-label', title)
        return
      }
      if (layer === 'waves') arrows(ctx, field.waves, sites, camera)
      if (layer === 'wind' || layer === 'upper' || layer === 'current') {
        const dense = layer === 'wind' && !dragging && !timer
        for (const cell of dense ? tracers : sites) {
          let prev
          for (const [i, v] of trail(field, cell.xyz, layer).entries()) {
            const point = project(v, camera)
            if (prev && point) {
              ctx.beginPath()
              ctx.moveTo(...prev)
              ctx.lineTo(...point)
              ctx.strokeStyle = 'rgba(255,255,255,' + (0.12 + 0.06 * i) + ')'
              ctx.lineWidth = dense ? 0.0019 : 0.0027
              ctx.stroke()
            }
            prev = point
          }
        }
      }
      const point = project((channel && workspace.selected()) || sites[site].xyz, camera)
      if (point) {
        ctx.beginPath()
        ctx.arc(...point, 0.013, 0, Math.PI * 2)
        ctx.lineWidth = 0.008
        ctx.strokeStyle = '#07121d'
        ctx.stroke()
        ctx.lineWidth = 0.004
        ctx.strokeStyle = '#ffe496'
        ctx.stroke()
      }
      const title = gas
        ? index
          ? 'Forced fluid'
          : 'Analytic'
        : bare
          ? model.terrain?.layers
            ? 'Airless relief'
            : index
              ? 'Raised terrain'
              : 'Flat terrain'
          : masks[p[id]]
      box.querySelector('strong').textContent =
        (index ? 'B' : 'A') +
        ' · ' +
        title +
        (field.season ? (field.deposits ? ' · Deposits' : ' · Reference') : '')
      box.querySelector('small').textContent =
        layer === 'waves'
          ? field.waves
            ? field.waves.period.toFixed(1) + ' s swell · ' + field.waves.shelter + '% local shelter'
            : 'No liquid'
          : bare
            ? model.terrain.layers
              ? model.terrain.layers.impacts.length.toLocaleString('en-US') +
                ' impact sites' +
                (model.terrain.layers.vents.length
                  ? ' · ' + model.terrain.layers.vents.length + ' vents'
                  : '')
              : 'Exposed rock'
            : count + ' cloudy sites'
      canvas.setAttribute('aria-label', title + ', ' + views[layer])
    }
    const cell = sites[site],
      w = cell.local,
      point = layer === 'deck' || project(cell.xyz, camera)
    const btn = $(id + 'Site')
    btn.textContent = layer === 'waves' ? 'Hydros JSON' : 'Atmos JSON'
    if (channel) {
      const g = model.terrain.sample(...(workspace.selected() ?? cell.xyz)).geology
      const label = index ? views[layer] : 'Base globe'
      box.querySelector('strong').textContent = (index ? 'B · ' : 'A · ') + label
      box.querySelector('small').textContent = index ? reading(layer, g) : reading('height', g)
      canvas.setAttribute('aria-label', label)
      btn.parentNode.querySelector('strong').textContent = 'Plate ' + g.plate
      btn.previousElementSibling.innerText = index
        ? [reading('impactM', g), reading('incisionM', g), reading('fractureM', g)].join(' · ')
        : [reading('rock', g), reading('delta', g), reading('hostM', g)].join(' · ')
      return
    }
    if (layer === 'waves') {
      if (drawSea) drawSea(btn, index, point)
      return
    }
    btn.disabled = !cell.recipe
    btn.parentNode.querySelector('strong').textContent =
      (layer === 'deck' ? (index ? 'Fluid · ' : 'Analytic · ') : '') +
      (bare ? 'Airless' : cell.kind) +
      (point ? '' : ' · far side')
    const cold = ['methane', 'uranus', 'neptune'].includes(p.medium)
    const rows = bare
      ? ['Ground only']
      : [
          w.wind.toFixed(1) +
            ' m/s wind · ' +
            w.rh.toFixed(0) +
            '% RH · ' +
            w.temp.toFixed(1) +
            (cold ? ' K' : ' °C'),
          w.lift.toFixed(2) + ' km lift · ' + (100 * cell.veil).toFixed(0) + '% upper veil',
        ]
    if (bare && model.terrain.layers) {
      const s = model.terrain.sample(...cell.xyz).geology
      btn.parentNode.querySelector('strong').textContent = 'Plate ' + s.plate + (point ? '' : ' · far side')
      rows[0] = Math.round(s.height).toLocaleString('en-US') + ' m above datum'
      if (s.fractureM) rows.push('Fracture relief ' + Math.round(s.fractureM) + ' m')
      if (s.basinMask > 0.5) rows.push('Broad basin')
      if (s.provinceM > 0) rows.push(Math.round(s.provinceM) + ' m of regional volcanic rock')
      if (s.blanketM > 0) rows.push(Math.round(s.blanketM) + ' m of volcanic deposits')
      if (s.basaltM > 0) rows.push(Math.round(s.basaltM) + ' m of basalt')
      if (s.impactM) rows.push('Impact relief ' + Math.round(s.impactM) + ' m')
    }
    if (!gas && !bare) {
      rows.push((w.fetch * 100).toFixed(0) + '% supply · ' + w.riseKm.toFixed(2) + ' km rise')
      if (field.season || layer === 'precipitation' || layer === 'deposits') {
        const { rain, snow } = precipitation(w, p.medium)
        rows.push('Rain ' + rain.toFixed(2) + ' · Snow ' + snow.toFixed(2) + ' kg/m²/day')
        if (w.wet > 0.5) {
          rows.push(((100 * w.ice) / w.wet).toFixed(0) + '% floating ice')
        } else if (field.season) {
          const margin = w.surfaceDelta * (cold ? 0.18 : 1)
          rows.push(
            'Ground ' + Math.abs(margin).toFixed(1) + ' K ' + (margin < 0 ? 'below' : 'above') + ' freezing',
          )
          rows.push(
            (w.snowKgM2 ?? 0).toFixed(1) +
              ' kg/m² snow · ' +
              (w.persistentSnowKgM2 ?? 0).toFixed(1) +
              ' persistent',
          )
        }
      }
      if (w.wet > 0.5)
        rows.push(
          w.liquidK.toFixed(1) +
            ' K · ' +
            Math.hypot(w.currentXMS, w.currentYMS, w.currentZMS).toFixed(2) +
            ' m/s current',
        )
    }
    if (cell.recipe)
      rows.push((cell.baseM / 1000).toFixed(2) + ' – ' + (cell.topM / 1000).toFixed(2) + ' km above launch')
    btn.previousElementSibling.innerText = rows.join('\n')
  })
}
// Integrate extinction along local south. Both profiles share a physical
// scale and launch level. Only the selected site constructs any voxels.
function sections(recipes) {
  const n = timer ? 20 : 56
  const volumes = recipes.map((r) => r && cloud(r.seed, r.params, n))
  const scale = Math.max(
    1,
    ...volumes
      .filter(Boolean)
      .map((v) => Math.max(v.extent[0] + Math.abs(v.params.outflow?.eastM ?? 0), 2 * v.state.top)),
  )
  volumes.forEach((v, i) => {
    const canvas = $('values').children[i].querySelector('canvas')
    canvas.width = 320
    canvas.height = 160
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#0f1e2b'
    ctx.fillRect(0, 0, 320, 160)
    if (!v) return
    const projection = document.createElement('canvas')
    projection.width = projection.height = n
    const stamp = projection.getContext('2d')
    const frame = stamp.createImageData(n, n)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        let tau = 0
        for (let z = 0; z < n; z++) tau += v.sigma[x + n * (y + n * z)] * v.step[2]
        frame.data.set(
          [226, 243, 255, 255 * Math.min(1, Math.log1p(tau) / Math.log(250))],
          4 * ((n - y - 1) * n + x),
        )
      }
    stamp.putImageData(frame, 0, 0)
    const k = 300 / scale
    ctx.drawImage(
      projection,
      160 + k * v.origin[0],
      155 - k * (v.origin[1] + v.extent[1]),
      k * v.extent[0],
      k * v.extent[1],
    )
  })
}

function stop() {
  clearInterval(timer)
  phase = 0
  timer = null
  $('play').textContent = 'Play'
}
const workspace = lab(
  () => p,
  (next) => {
    p = next
    sync()
  },
  stop,
  draw,
)
function choose(next, fresh = false) {
  stop()
  if (fresh) {
    zoom.value = '1'
    snow.reset()
  }
  if (fresh || next.landSeed !== p?.landSeed) workspace.reset(true)
  p = next
  if (!$('geologist').hidden) {
    sync()
    if (workspace.update(p, fresh)) return
  }
  draw()
}
for (const id of controls) {
  const el = $(id)
  if (flightKeys.includes(id) && el.type === 'range')
    el.onchange = () => {
      if (p.layer === 'deck') flight(false, id === 'exposure' && skyFrame?.width === 570)
    }
  el.oninput = () => {
    if (!el.validity.valid) return
    const next = { ...p, [id]: number(id) ? el.valueAsNumber : el.value }
    if (['site', 'longitude', 'latitude', 'longitudeB', 'latitudeB'].includes(id)) workspace.reset()
    if (id === 'geology' && next.geology === 'volcanic' && !p.ventVariety) next.ventVariety = 95
    if (id === 'surfaceFamily') return choose(varySurface(next, p.featureSeed))
    if (p.layer === 'deck' && flightKeys.includes(id) && el.type === 'range') {
      stop()
      p = next
      sync()
      flight(true, id === 'exposure')
      return
    }
    if (id === 'medium')
      Object.assign(
        next,
        planetDefaults(next.medium),
        flowDefaults(next.medium, p.medium === 'none' ? 74 : p.humidity),
        {
          chemistrySeed: p.chemistrySeed,
        },
      )
    if (id === 'layer' && ['deposits', 'placement'].includes(next.layer) && p.deposits === 'off')
      next.deposits = 'right'
    if (id === 'cyclone') selectedSlot = 'V' + next.cyclone
    if (id === 'medium' && next.medium !== 'none' && p.medium === 'none') next.humidity = 74
    choose(next)
  }
  // Rebuild the terrain once on release, even for dense crater surveys.
  if (['detailPct', 'eddyPct', 'projectionPct'].includes(id) || Object.hasOwn(landformControls, id)) {
    el.onchange = el.oninput
    el.oninput = () => (el.nextElementSibling.value = el.value + '%')
  }
}
const snow = snowView(() => choose(p), save)
function fixedSnow(name) {
  workspace.reset(true)
  snow.reset({ terrain: 'coast' })
  zoom.value = '1'
  choose({ ...snowExample(name), layer: 'placement' })
}
$('snowWater').onclick = () => fixedSnow('water')
$('snowMethane').onclick = () => fixedSnow('methane')
$('snowBack').onclick = () => choose({ ...p, layer: 'deposits' })
$('snowLocal').onclick = () => {
  const point = workspace.selected()
  const next = { ...p, layer: 'placement', deposits: p.deposits === 'off' ? 'right' : p.deposits }
  if (point) {
    const [z, y, x] = point
    const longitude = +((Math.atan2(x, z) * 180) / Math.PI).toFixed(4)
    const latitude = +((Math.asin(y) * 180) / Math.PI).toFixed(4)
    Object.assign(next, p.linked ? { latitude, longitude } : { latitudeB: latitude, longitudeB: longitude })
  }
  snow.reset()
  choose(next)
}
$('depositTest').onclick = () => choose({ ...p, left: p.right, deposits: 'right', layer: 'deposits' })
$('quarter').onclick = () => choose({ ...p, tick: Math.min(0xffffffff, p.tick + 2 * p.yearDays) })
$('shelterTest').onclick = () => choose({ ...p, left: p.right, shelter: 100 })
$('linked').oninput = () =>
  choose({ ...p, linked: $('linked').checked, latitudeB: p.latitude, longitudeB: p.longitude })
$('resetView').onclick = () => choose({ ...p, latitude: 0, longitude: 0, latitudeB: 0, longitudeB: 0 }, true)
for (const id of names) {
  const canvas = $(id + 'Disc')
  let drag, request
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || !e.deltaY) return
      const target = zoom.selectedIndex - Math.sign(e.deltaY)
      if (!zoom.options[target]) return
      e.preventDefault()
      zoom.selectedIndex = target
      zoom.onchange()
    },
    { passive: false },
  )
  canvas.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return
    const rect = canvas.getBoundingClientRect()
    const x = e.clientX - rect.left,
      y = e.clientY - rect.top
    if (Math.hypot(x - rect.width / 2, y - rect.height / 2) > 0.47 * rect.width * +zoom.value) return
    canvas.setPointerCapture(e.pointerId)
    drag = {
      pointer: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      start: view(p, id),
      width: rect.width,
      moved: false,
    }
  }
  canvas.onpointermove = (e) => {
    if (e.pointerId !== drag?.pointer) return
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y
    if (!drag.moved && Math.hypot(dx, dy) < 5) return
    if (!drag.moved) stop()
    drag.moved = true
    workspace.reset()
    p = rotate(p, id, drag.start, dx / drag.width / +zoom.value, dy / drag.width / +zoom.value)
    if (!request)
      request = requestAnimationFrame(() => {
        request = null
        draw(0, id)
      })
  }
  function finish(e) {
    if (e.pointerId !== drag?.pointer) return
    const { moved } = drag
    drag = null
    cancelAnimationFrame(request)
    request = null
    if (moved) return draw()
    if (e.type !== 'pointerup') return
    const camera = { ...view(p, id), zoom: +zoom.value }
    const rect = canvas.getBoundingClientRect()
    const x = (e.clientX - rect.left) / rect.width,
      y = (e.clientY - rect.top) / rect.height
    if (Math.hypot(x - 0.5, y - 0.5) > 0.47 * +zoom.value) return
    workspace.point(terrainPoint(x, y, camera))
    let distance = Infinity,
      site
    if (p.layer === 'pressure') {
      for (const e of pair[1].field.stormMap.events) {
        const a = project(e.xyz, camera)
        if (!a) continue
        const d = Math.hypot(a[0] - x, a[1] - y)
        if (d < distance) {
          distance = d
          selectedSlot = e.slot
        }
      }
      return choose(p)
    }
    for (const cell of pair[0].sites) {
      const a = project(cell.xyz, camera)
      if (!a) continue
      const d = Math.hypot(a[0] - x, a[1] - y)
      if (d < distance) {
        site = cell.id
        distance = d
      }
    }
    choose({ ...p, site })
  }
  canvas.onpointercancel = canvas.onlostpointercapture = canvas.onpointerup = finish
  $(id + 'Site').onclick = () => {
    const { field, sites } = pair[names.indexOf(id)]
    const cell = sites[p.site]
    save(id + '-site-' + p.site + '.json', p.layer === 'waves' ? field.waves.recipe(cell) : cell.recipe)
  }
}
function advance() {
  if (p.tick === 4294967295) stop()
  else p.tick++
  draw()
}
for (const randomize of [vary, varyPlanet]) {
  const button = randomize === vary ? 'vary' : 'varyPlanet'
  $(button).onclick = () => {
    selectedSlot = undefined
    choose(randomize(p, (p.seed + 1) >>> 0))
  }
}
$('north').onclick = () => choose({ ...p, latitude: p.latitude === 90 ? 0 : 90 })
$('next').onclick = () => {
  stop()
  advance()
}
$('play').onclick = () => {
  if (timer) {
    stop()
    draw()
  } else {
    timer = setInterval(() => {
      if (p.layer === 'deck') {
        if (p.flight >= 120) {
          stop()
          draw()
          return
        }
        p.flight += 0.5
        $('flight').value = p.flight
        $('flight').nextElementSibling.value = p.flight + ' s'
        flight()
        return
      }
      phase = (phase + 1) % 3
      if (!phase || p.tick === 4294967295) advance()
      else draw(phase / 3)
    }, 90)
    $('play').textContent = 'Pause'
  }
}
// Downloads always describe an exact, seekable tick.
for (const id of ['field', 'splats', 'save', 'picture', 'leftSite', 'rightSite']) {
  $(id).addEventListener(
    'click',
    () => {
      if (timer) {
        stop()
        draw()
      }
    },
    true,
  )
}
function save(name, data) {
  const a = document.createElement('a')
  a.download = name
  a.href = URL.createObjectURL(
    data instanceof Blob ? data : new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
  )
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
$('save').onclick = () =>
  save('planet.json', {
    tool: planetTool,
    version: 1,
    params: p,
    zoom: +zoom.value === 1 ? undefined : +zoom.value,
    review: workspace.snapshot(),
    snow: p.layer === 'placement' ? snow.snapshot() : undefined,
  })
$('splats').onclick = () =>
  save('planet-clouds.zip', new Blob([splatPacket(pair[1], p)], { type: 'application/zip' }))
$('field').onclick = () =>
  save('planet-field.zip', new Blob([packet(p, pair, model.source)], { type: 'application/zip' }))
$('picture').onclick = () => {
  const canvas = document.createElement('canvas')
  const camera = view(p, 'right')
  paint(canvas, pair[1].field, 256, camera.longitude, 'cloud', camera.latitude)
  canvas.toBlob((blob) => save('planet.png', blob))
}
$('load').onclick = () => $('file').click()
$('file').onchange = async (e) => {
  try {
    const { params, zoom: scale, review, snow: snowState } = readPlanet(JSON.parse(await e.target.files[0].text()))
    const next = { ...preset(params.world), ...planetDefaults(params.medium), detailPct: 0 }
    // Saves from before persistent storms keep the original forcing.
    if (params.ovalChance === undefined) next.ovalChance = 0
    const limits = planetLimits(params.medium)
    if (params.linked !== undefined) {
      if (typeof params.linked !== 'boolean') throw Error('Invalid camera link')
      next.linked = params.linked
    }
    for (const id of controls) {
      if (
        (Object.hasOwn(depositDefaults, id) ||
          Object.hasOwn(stormDefaults, id) ||
          Object.hasOwn(planetDefaults(params.medium), id) ||
          Object.hasOwn(waveDefaults, id) ||
          flightKeys.includes(id) ||
          id === 'detailPct' ||
          id === 'geology' ||
          id === 'surfaceFamily' ||
          Object.hasOwn(landformDefaults, id) ||
          id === 'eddyPct' ||
          id === 'projectionPct' ||
          id === 'vortexCore' ||
          id === 'ringExchange' ||
          id === 'counterflow' ||
          id === 'ovalRate' ||
          id === 'latitudeB' ||
          id === 'longitudeB') &&
        params[id] === undefined
      )
        continue
      const el = $(id).cloneNode(true)
      el.disabled = false
      bounds(el, limits[id])
      el.value = params[id]
      if (!el.validity.valid || (number(id) ? el.valueAsNumber : el.value) !== params[id])
        throw Error('Invalid ' + id)
      next[id] = params[id]
    }
    selectedSlot = undefined
    stop()
    workspace.reset(true)
    snow.reset(snowState)
    zoom.value = [2, 4, 8, 16, 32, 64].includes(scale) ? scale : 1
    p = next
    sync()
    await workspace.restore(review)
    $('message').textContent = 'Loaded ' + next.world
  } catch (err) {
    $('message').textContent = err.message
    throw err
  } finally {
    e.target.value = ''
  }
}
for (const name in worlds) {
  const b = document.createElement('button')
  b.textContent = name
  const icon = document.createElement('canvas')
  b.prepend(icon)
  b.onclick = () => choose(labPreset(name), true)
  $('worlds').append(b)
}
if (location.hash === '#snow' || location.hash === '#methane-snow')
  fixedSnow(location.hash === '#snow' ? 'water' : 'methane')
else if (location.hash === '#uplift') {
  zoom.value = '4'
  choose({ ...labPreset('Rain shadow'), tick: 71, site: 163, longitude: 93.77, latitude: 21.18 })
  $('geometry').open = true
} else if (location.hash === '#inlets') {
  p = labPreset('Rain shadow')
  sync()
  workspace.open()
} else if (location.hash === '#geologist' || location.hash === '#diffusion') {
  const coast = location.hash === '#diffusion'
  p = coast
    ? { ...preset('Snow line'), geology: 'plates', layer: 'surface', detailPct: 0 }
    : {
        ...preset('Bare rock'),
        detailPct: 80,
        landSeed: 29,
        radiusKm: 6371,
        geology: 'volcanic',
        ventVariety: 95,
        provincePct: 100,
        peakKm: 5,
        wearPct: 65,
        layer: 'surface',
      }
  sync()
  workspace.open(coast ? { diffusion: true } : { feature: 'fields' })
} else if (location.hash === '#hurricane') $('stormDemo').click()
else if (location.hash === '#rings') choose({ ...labPreset('Narrow jets'), jets: 'rings', layer: 'wind' })
else if (location.hash === '#trades')
  choose({ ...labPreset('Mixed coast'), jets: 'trades', layer: 'wind', spin: 0.13, eddies: 5, inflow: 0.2 })
else if (location.hash === '#bombardment')
  choose({ ...labPreset('Lunar highlands'), impactDensity: 500, craterletsPct: 500 })
else if (location.hash === '#shell') choose(labPreset('Fractured ice'))
else if (location.hash === '#dust') choose(labPreset('Dust plains'))
else if (location.hash === '#lava') choose(labPreset('Volcanic plains'))
else if (location.hash === '#moon') choose(labPreset('Lunar highlands'))
else if (location.hash === '#volcano')
  choose({
    ...labPreset('Snow line'),
    geology: 'volcanic',
    ventVariety: 95,
    layer: 'surface',
    longitude: 18,
    latitude: 0,
  })
else if (location.hash === '#lab') choose(labPreset('Active crust'))
else if (location.hash === '#plates')
  choose({ ...labPreset('Snow line'), geology: 'plates', layer: 'surface', longitude: 18, latitude: 0 })
else if (location.hash === '#deposits') choose(labPreset('Snow line'))
else if (location.hash === '#ice') choose(labPreset('Fast jets'))
else if (location.hash === '#pole') {
  zoom.value = '2'
  choose({ ...labPreset('Narrow jets'), latitude: 90 })
} else if (location.hash === '#belts') choose(labPreset('Narrow jets'))
else choose(labPreset('Mixed coast'))
// Yield between thumbnails so the first experiment is immediately usable.
const icons = $('worlds').dataset.icons?.split(' ')
const buttons = Array.from($('worlds').children)
function thumbnail() {
  const b = buttons.shift()
  if (!b) return
  if (icons?.length) {
    const raw = unzlibSync(Uint8Array.from(atob(icons.shift()), (c) => c.charCodeAt(0)))
    const canvas = b.firstChild
    canvas.width = canvas.height = 80
    canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(raw), 80), 0, 0)
    return thumbnail()
  }
  const settings = labPreset(b.textContent)
  paint(b.firstChild, experiment(settings).frame()[1].field, 100, settings.longitude, 'cloud', settings.latitude)
  requestAnimationFrame(thumbnail)
}
requestAnimationFrame(thumbnail)
