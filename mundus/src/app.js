import { markers, inspector } from './storm-view.js'
import { stormDefaults } from './storms.js'
import { waveDefaults } from './waves.js'
import { arrows, seaProfiles } from './sea-view.js'
import { view, rotate, project } from './view.js'
import { experiment, worlds, preset, media, vary, varyPlanet, planetLimits, planetDefaults } from './model.js'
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
  surface: 'Surface and belt colors are illustrative. The shoreline comes from Orbis.',
  upper: 'Only lofted moisture is visible above the base globe. White trails follow the upper wind.',
}
const options = (el, values) => {
  for (const [key, label] of Object.entries(values)) el.add(new Option(label, key))
}
options($('layer'), views)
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
control('world', 'latitude', 'Tilt', [-180, 180], 1, '°')
control('world', 'latitudeB', 'B · tilt', [-180, 180], 1, '°')
control('world', 'longitudeB', 'B · longitude', [-180, 180], 1, '°')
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
control('stormControls', 'cyclone', 'Forced low #', [0, 24], 1)
control('stormControls', 'arms', 'Spiral arms', [0, 6], 1)
control('stormControls', 'dropPct', 'Pressure drop', [0, 12], 0.1, '%')
control('stormControls', 'eyePct', 'Eye diameter', [0.1, 0.9], 0.05, '%')
control('stormControls', 'wallPct', 'Wind radius', [0.5, 1.5], 0.05, '%')
control('world', 'landSeed', 'Terrain seed', uint)
control('world', 'coverage', 'Basin area', [0, 100], 1, '%')
control('world', 'peakKm', 'Peak relief', [0, 10], 0.1, ' km')
control('world', 'currentPct', 'Wind to liquid', [0, 5], 0.1, '%')
control('world', 'left', 'A · surface', masks)
control('world', 'right', 'B · surface', masks)
control('waveControls', 'surfaceWind', 'Wind fraction', [0, 100], 1, '%')
control('waveControls', 'shelter', 'B · local shelter', [0, 100], 1, '%')
control('waveControls', 'swellPct', 'Swell input', [0, 100], 1, '%')
control('waveControls', 'waveDepth', 'Basin depth', [1, 100], 1, ' m')
control('waveControls', 'shelf', 'Shelf depth loss', [0, 98], 1, '%')
control('lower', 'mode', 'Flow model', { fluid: 'Forced fluid', analytic: 'Analytic' })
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
  const gas = Object.hasOwn(decks, p.medium),
    bare = p.medium === 'none'
  const limits = planetLimits(p.medium)
  for (const id of controls) {
    const el = $(id)
    bounds(el, limits[id])
    el.value = p[id]
    el.disabled =
      (id === 'counterflow' && p.jets !== 'trades') ||
      (id === 'bands' && p.jets === 'trades' && !gas) ||
      (id === 'ringExchange' && p.jets !== 'rings') ||
      (!gas &&
        ['ovalChance', 'ovalRate', 'chemistrySeed', 'mixing', 'bandContrast', 'cloudTint'].includes(id)) ||
      (gas && ['mode', 'landSeed', 'coverage', 'peakKm', 'currentPct', 'left', 'right'].includes(id)) ||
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
  $('layer').querySelector('[value=waves]').disabled = gas || bare
  $('layer').querySelector('[value=current]').disabled = gas || bare
  $('layer').querySelector('[value=supply]').disabled = gas || bare
  $('layer').querySelector('[value=upper]').disabled = bare || p.layers === 1
  for (const id of ['front', 'wind', 'pressure'])
    $('layer').querySelector('[value=' + id + ']').disabled = bare
  if ($('layer').selectedOptions[0]?.disabled) $('layer').value = p.layer = 'cloud'
  const flying = p.layer === 'deck'
  const pressure = p.layer === 'pressure'
  $('stormControls').hidden = !pressure
  $('values').hidden = $('inspector').parentNode.hidden = pressure
  $('stormView').hidden = !pressure
  $('cameras').firstChild.textContent = pressure
    ? 'Drag to rotate · Tap a system'
    : 'Drag to rotate · Tap to inspect'
  $('waveControls').hidden = p.layer !== 'waves'
  $('shelterTest').disabled = bare || gas || p.right === 'dry' || !p.coverage
  $('inspector').textContent =
    p.layer === 'waves' ? 'Wave inspector · common height scale' : 'Parcel inspector · east → · common scale'
  $('pair').hidden = flying
  $('flightView').hidden = $('flightControls').hidden = !flying
  $('longitude').parentNode.hidden = flying
  $('latitude').disabled = flying
  $('latitudeB').disabled = $('longitudeB').disabled = flying || p.linked
  $('latitude').parentNode.firstChild.nodeValue = p.linked ? 'Tilt' : 'A · tilt'
  $('longitude').parentNode.firstChild.nodeValue = p.linked ? 'Longitude' : 'A · longitude'
  $('cameras').hidden = flying
  $('linked').checked = p.linked
  $('angle').value = p.longitude + '°'
  for (const b of $('worlds').children) b.setAttribute('aria-pressed', b.textContent === p.world)
}
function paint(canvas, field, n, longitude, layer, latitude = 0) {
  canvas.width = canvas.height = n
  const ctx = canvas.getContext('2d')
  ctx.putImageData(new ImageData(render(field, n, longitude, layer, latitude), n, n), 0, 0)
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
    ...preset('Open ocean'),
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
  $('legend').textContent = bare ? 'No atmospheric column. Both views show exposed terrain.' : notes[layer]
  $('splats').disabled = layer !== 'deck' && !pair[1].sites[site].recipe
  $('splats').textContent = layer === 'deck' ? 'Deck splats ZIP' : 'B · cloud splats ZIP'
  const drawSea = !dragging && layer === 'waves' && seaProfiles(pair, site)
  if (!dragging && layer !== 'waves' && layer !== 'pressure')
    sections(pair.map((side) => side.sites[site].recipe))
  if (layer === 'deck') flight()
  $('message').textContent =
    layer === 'deck'
      ? 'Preview only. Relative height uses the middle cloud deck as zero. Night level 4 means 0.01% of incident light.'
      : 'Drag to rotate. Click or tap to inspect the same parcel on both planets.'
  if (layer === 'waves')
    $('message').textContent = 'Select liquid on either globe. Open Hydros JSON in the Swell lab.'
  if (layer === 'pressure') showPressure(dragging)
  pair.forEach(({ field, sites, count }, index) => {
    const id = names[index],
      canvas = $(id + 'Disc'),
      box = canvas.parentNode
    if (dragging && !linked && dragging !== id) return
    const camera = view(p, id)
    if (layer !== 'deck') {
      const n = dragging ? 144 : timer ? 210 : 480,
        ctx = paint(
          canvas,
          field,
          n,
          camera.longitude,
          layer === 'pressure' && index ? 'gradient' : layer,
          camera.latitude,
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
      const point = project(sites[site].xyz, camera)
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
          ? index
            ? 'Raised terrain'
            : 'Flat terrain'
          : masks[p[id]]
      box.querySelector('strong').textContent = (index ? 'B' : 'A') + ' · ' + title
      box.querySelector('small').textContent =
        layer === 'waves'
          ? field.waves
            ? field.waves.period.toFixed(1) + ' s swell · ' + field.waves.shelter + '% local shelter'
            : 'No liquid'
          : count + ' cloudy sites'
      canvas.setAttribute('aria-label', title + ', ' + views[layer])
    }
    const cell = sites[site],
      w = cell.local,
      point = layer === 'deck' || project(cell.xyz, camera)
    const btn = $(id + 'Site')
    btn.textContent = layer === 'waves' ? 'Hydros JSON' : 'Atmos JSON'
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
    if (!gas && !bare) {
      rows.push((w.fetch * 100).toFixed(0) + '% supply · ' + w.riseKm.toFixed(2) + ' km rise')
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
function choose(next) {
  stop()
  p = next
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
    if (p.layer === 'deck' && flightKeys.includes(id) && el.type === 'range') {
      stop()
      p = next
      sync()
      flight(true, id === 'exposure')
      return
    }
    if (id === 'medium') Object.assign(next, planetDefaults(next.medium), { chemistrySeed: p.chemistrySeed })
    if (id === 'cyclone') selectedSlot = 'V' + next.cyclone
    if (id === 'medium' && next.medium !== 'none' && p.medium === 'none') next.humidity = 74
    choose(next)
  }
}
$('shelterTest').onclick = () => choose({ ...p, left: p.right, shelter: 100 })
$('linked').oninput = () =>
  choose({ ...p, linked: $('linked').checked, latitudeB: p.latitude, longitudeB: p.longitude })
$('resetView').onclick = () => choose({ ...p, latitude: 0, longitude: 0, latitudeB: 0, longitudeB: 0 })
for (const id of names) {
  const canvas = $(id + 'Disc')
  let drag, request
  canvas.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return
    const rect = canvas.getBoundingClientRect()
    const x = e.clientX - rect.left,
      y = e.clientY - rect.top
    if (Math.hypot(x - rect.width / 2, y - rect.height / 2) > 0.47 * rect.width) return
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
    p = rotate(p, id, drag.start, dx / drag.width, dy / drag.width)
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
    const camera = view(p, id)
    const rect = canvas.getBoundingClientRect()
    const x = (e.clientX - rect.left) / rect.width,
      y = (e.clientY - rect.top) / rect.height
    if (Math.hypot(x - 0.5, y - 0.5) > 0.47) return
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
$('save').onclick = () => save('mundus.json', { tool: 'Mundus', version: 1, params: p })
$('splats').onclick = () =>
  save('mundus-clouds.zip', new Blob([splatPacket(pair[1], p)], { type: 'application/zip' }))
$('field').onclick = () =>
  save('mundus.zip', new Blob([packet(p, pair, model.source)], { type: 'application/zip' }))
$('picture').onclick = () => {
  const canvas = document.createElement('canvas')
  const camera = view(p, 'right')
  paint(canvas, pair[1].field, 256, camera.longitude, 'cloud', camera.latitude)
  canvas.toBlob((blob) => save('planet.png', blob))
}
$('load').onclick = () => $('file').click()
$('file').onchange = async (e) => {
  try {
    const { tool, version, params } = JSON.parse(await e.target.files[0].text())
    if (tool !== 'Mundus' || version !== 1) throw Error('Expected a Mundus planet')
    const next = { ...preset(params.world), ...planetDefaults(params.medium) }
    // Saves from before persistent storms keep the original forcing.
    if (params.ovalChance === undefined) next.ovalChance = 0
    const limits = planetLimits(params.medium)
    if (params.linked !== undefined) {
      if (typeof params.linked !== 'boolean') throw Error('Invalid camera link')
      next.linked = params.linked
    }
    for (const id of controls) {
      if (
        (Object.hasOwn(stormDefaults, id) ||
          Object.hasOwn(planetDefaults(params.medium), id) ||
          Object.hasOwn(waveDefaults, id) ||
          flightKeys.includes(id) ||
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
    choose(next)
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
  b.onclick = () => choose(preset(name))
  $('worlds').append(b)
}
if (location.hash === '#hurricane') $('stormDemo').click()
else if (location.hash === '#rings') choose({ ...preset('Narrow jets'), jets: 'rings', layer: 'wind' })
else if (location.hash === '#trades')
  choose({ ...preset('Mixed coast'), jets: 'trades', layer: 'wind', spin: 0.13, eddies: 5, inflow: 0.2 })
else if (location.hash === '#ice') choose(preset('Fast jets'))
else if (location.hash === '#belts') choose(preset('Narrow jets'))
else choose(preset('Mixed coast'))
// Yield between thumbnails so the first experiment is immediately usable.
const buttons = Array.from($('worlds').children)
function thumbnail() {
  const b = buttons.shift()
  if (!b) return
  const settings = preset(b.textContent)
  paint(
    b.firstChild,
    experiment(settings).frame()[1].field,
    100,
    settings.longitude,
    'cloud',
    settings.latitude,
  )
  requestAnimationFrame(thumbnail)
}
requestAnimationFrame(thumbnail)
