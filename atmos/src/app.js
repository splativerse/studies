import { scaleGuide } from '../../scale.js'
import {
  decks,
  deckParams,
  windows,
  retentions,
  retained,
  heightKm,
  species,
  pressureText,
  frozen,
} from './decks.js'
import { pressureFed } from './source.js'
import { titan } from './model.js'
import { precipitationPanel } from './fallout.js'
import { banding } from './banding.js'
import { mixer } from './mixer.js'
import { gases, proportions } from './gases.js'
import { groups } from './groups.js'
import { inventory } from './rain.js'
import { giant } from './model.js'
import { atlas, choices, recipe, restore } from './atlas.js'
import { controlsFor, keys, studies, format as formatted, defaults, sample as sampled } from './model.js'
import { underlay } from './receiver.js'
import { coldFront, frontalAir } from './front.js'
import { cloud, clamp, variation } from './volume.js'
import { interior } from './bodies.js'
import { adaptive, fit, freeFit, reconstruct } from './gaussian.js'
import { light, camera, render, error, slice, transmissionError } from './render.js'
import { packet, sampleRecipe } from './packet.js'
import { column } from './parcel.js'

const $ = (id) => document.getElementById(id)
const el = (tag, parent, cls, text) => {
  const item = document.createElement(tag)
  if (cls) item.className = cls
  if (text != null) item.textContent = text
  parent.append(item)
  return item
}
const options = (node, entries, value) => {
  node.replaceChildren(...entries.map(([k, name]) => new Option(name, k)))
  node.value = value
}
let fields
const format = (k, x) => formatted(k, x, state.base)
const sample = (k, t) => sampled(k, t, state.base)
const letters = 'XYZUVWAB'
const km = (x) => (x === null ? '—' : (x / 1000).toFixed(2) + ' km')
function paint(canvas, pixels, w, h = w) {
  canvas.width = w
  canvas.height = h
  canvas.getContext('2d').putImageData(new ImageData(pixels, w, h), 0, 0)
}
function save(name, content) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob([content], { type: name.endsWith('zip') ? 'application/zip' : 'application/json' }),
  )
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
let state,
  scaled = false,
  revision = 0
const group = groups(
  () => state,
  save,
  draw,
  () => {
    // The default heat input starts convection across the entire domain.
    // Offer the demonstration sounding only on the untouched launch preset.
    const base = state.base
    if (
      $('study').value !== 'Cloud onset' ||
      base.blend ||
      base.source ||
      base.liquid !== 'water' ||
      !keys.every((k) => base[k] === (k === 'solar' ? 30 : defaults[k]))
    )
      return false
    Object.assign(base, frontalAir)
    $('study').value = 'custom'
    controls()
    return true
  },
)
let grouped = false
mixer(
  () => ({ base: state.base, layers: grouped ? group.recipe().layers : null }),
  (p) => {
    state.base = p
    $('study').value = 'custom'
    controls()
  },
)
function tab(active) {
  group.stop()
  grouped = active
  for (const id of ['systems', 'systemFields', 'typeLabel', 'systemType', 'timeBox']) $(id).hidden = !active
  for (const id of ['single', 'study', 'studyTitle', 'sweeps', 'inspect']) $(id).hidden = active
  $('singleTab').setAttribute('aria-pressed', !active)
  $('groupTab').setAttribute('aria-pressed', active)
  $('save').textContent = active ? 'Save group' : 'Save array'
  $('tip').hidden = true
  document.querySelector('aside').scrollTop = 0
  controls()
}
$('singleTab').onclick = () => tab(false)
$('groupTab').onclick = () => tab(true)
function formSeeds() {
  const { shapeSeed, sizeSeed } = state?.base ?? {}
  return { seededSize: true, shapeSeed, sizeSeed }
}
function preset(name, seed = 1729) {
  const [changes, axes] = studies[name]
  state = {
    seed,
    varySeeds: state?.varySeeds ?? false,
    axes: [...axes],
    base: { ...defaults, ...formSeeds(), solar: 30, ...changes },
    n: axes.length === 3 ? 3 : 4,
  }
  controls()
}
function controls() {
  const { axes, base, n } = state
  fields = controlsFor(base)
  $('sourceLayer').disabled = !!base.deck
  $('deckControls').hidden = !base.deck
  if (base.deck) {
    $('windowKm').value = heightKm(base)
    $('retained').value = retained(base)
    $('deckInfo').textContent =
      decks[base.deck].band.join('–') +
      ' bar · ' +
      species(base) +
      ' window. Height starts at launch pressure.'
  }
  $('sourceLayer').value = pressureFed(base) ? 'pressure' : 'surface'
  $('feedLabel').hidden = !pressureFed(base)
  $('feedPercent').value = base.feedPercent ?? 2
  $('feedOut').value = $('feedPercent').value + '%'

  $('medium').value = base.blend ? 'blend' : (base.deck ?? base.carrier ?? base.liquid)
  $('makeMix').textContent = base.blend
    ? 'Edit ' +
      Object.keys(proportions(base))
        .map((k) => gases[k][1])
        .join(' · ') +
      ' ↗'
    : 'Edit atmosphere ↗'
  $('mode').value = axes.length
  syncSeeds()
  options(
    $('n'),
    choices(axes).map((x) => [x, x + ' per axis']),
    n,
  )
  $('axes').replaceChildren()
  $('legend').replaceChildren()
  axes.forEach((k, i) => {
    const line = el('label', $('axes'))
    const title = el('span', $('legend'))
    for (const node of [line, title]) el('b', node, 'badge b' + (i % 3), letters[i])
    title.append(fields[k].label + ' ' + sample(k, 0) + '–' + format(k, sample(k, 1)))
    const sel = el('select', line)
    options(
      sel,
      keys.map((key) => [key, fields[key].label]),
      k,
    )
    sel.onchange = () => {
      const j = axes.indexOf(sel.value)
      if (j !== -1) axes[j] = k
      axes[i] = sel.value
      controls()
    }
  })
  $('scope').textContent = 'Sweeps replace base values in the array. X runs right, Y runs down.'
  $('fields').replaceChildren()
  for (const [name, group] of [
    ['Wind direction', ['bearing', 'vertical']],
    ['Air parcel', keys.slice(0, 4)],
    ['Environment', keys.slice(4, 8)],
    ['Atmosphere & heat', ['mix', 'heat', 'flux', 'solar', 'albedo']],
    ['Cloud & light', ['radius', 'width', 'sun', 'texture', 'exposure']],
  ]) {
    const d = el('details', $('fields'))
    d.open = true
    el('summary', d, '', name)
    for (const k of group) {
      const { label, hint, min, max, step } = fields[k]
      const row = el(
        'label',
        d,
        '',
        label + (!grouped && axes.includes(k) ? ' · ' + letters[axes.indexOf(k)] : ''),
      )
      row.title = hint
      const out = el('output', row, '', format(k, base[k]))
      const input = el('input', row)
      input.dataset.parameter = k
      Object.assign(input, { type: 'range', min, max, step, value: base[k] })
      input.oninput = () => {
        base[k] = +input.value
        out.value = format(k, base[k])
      }
      input.onchange = () => {
        if (grouped || !axes.includes(k)) draw()
      }
    }
  }
  draw()
}
options(
  $('study'),
  [...Object.keys(studies).map((s) => [s, s]), ['custom', 'Custom study']],
  Object.keys(studies)[0],
)
$('study').lastChild.disabled = true
$('study').onchange = (e) => preset(e.target.value, state.seed)
$('sourceLayer').onchange = (e) => {
  state.base.source = e.target.value
  controls()
}
$('feedPercent').oninput = (e) => {
  state.base.feedPercent = +e.target.value
  $('feedOut').value = e.target.value + '%'
}
$('feedPercent').onchange = draw
const deckOptions = el('optgroup', $('medium'))
deckOptions.label = 'Deep atmospheres · H₂ + He'
for (const [key, d] of Object.entries(decks)) deckOptions.append(new Option(d.name, key))
for (const fraction of retentions) $('retained').append(new Option(fraction + '%', fraction))
$('retained').onchange = () => {
  state.base.retainedPercent = +$('retained').value
  draw()
}
for (const km of windows) $('windowKm').append(new Option(km + ' km', km))
$('windowKm').onchange = () => {
  const p = state.base
  p.windowKm = +$('windowKm').value
  p.cap = Math.min(p.cap, p.windowKm)
  p.lift = Math.min(p.lift, p.windowKm)
  controls()
}
$('medium').onchange = (e) => {
  if (Object.hasOwn(decks, e.target.value)) {
    $('study').value = 'custom'
    state.base = { ...defaults, ...formSeeds(), ...deckParams(e.target.value) }
    controls()
    return
  }
  const name =
    e.target.value === 'methane'
      ? 'Methane over Titan'
      : e.target.value === 'hydrogen'
        ? 'custom'
        : 'Cloud onset'
  $('study').value = name
  state.base = { ...defaults, ...formSeeds(), solar: 30, ...(name === 'custom' ? giant : studies[name][0]) }
  controls()
}
function syncSeeds() {
  $('seed').value = state.seed
  $('varySeeds').checked = !!state.varySeeds
  const pinned = state.base.shapeSeed !== undefined && state.base.sizeSeed !== undefined
  $('shuffleTiles').disabled = pinned
  $('shuffleTiles').textContent = pinned ? 'Both seeds pinned' : 'Shuffle tiles'
  $('shuffleTiles').title = pinned
    ? 'Clear Shape or Size in the sidebar to shuffle tiles'
    : 'Draw a new main seed and vary unpinned seeds across tiles'
  for (const k of ['shapeSeed', 'sizeSeed']) {
    $(k).value = state.base[k] ?? ''
    $(k).placeholder = k === 'sizeSeed' && !state.base.seededSize ? 'Original' : String(state.seed)
  }
}
for (const name of ['Shape', 'Size']) {
  const k = name.toLowerCase() + 'Seed'
  $(k).onchange = () => {
    if ($(k).validity.valid) {
      if ($(k).value === '') delete state.base[k]
      else state.base[k] = +$(k).value
      if (name === 'Size') state.base.seededSize = true
      draw()
    }
    syncSeeds()
  }
  $('roll' + name).onclick = () => {
    $(k).value = crypto.getRandomValues(new Uint32Array(1))[0]
    $(k).onchange()
  }
}
$('varySeeds').onchange = () => {
  state.varySeeds = $('varySeeds').checked
  draw()
}
$('shuffleTiles').onclick = () => {
  state.varySeeds = true
  shuffleSeed()
}
$('roll').onclick = shuffleSeed
function shuffleSeed() {
  state.seed = crypto.getRandomValues(new Uint32Array(1))[0]
  syncSeeds()
  draw()
}
$('seed').onchange = (e) => {
  if (e.target.value && e.target.validity.valid) state.seed = +e.target.value
  syncSeeds()
  draw()
}
$('mode').onchange = (e) => {
  state.axes = [
    ...new Set([...state.axes, 'lift', 'cap', 'width', 'shear', 'temp', 'rh', 'gravity', ...keys]),
  ].slice(0, +e.target.value)
  if (!choices(state.axes).includes(state.n)) state.n = choices(state.axes)[0]
  controls()
}
$('n').onchange = (e) => {
  state.n = +e.target.value
  draw()
}
for (const id of ['fit', 'scale'])
  $(id).onclick = () => {
    scaled = id === 'scale'
    $('fit').setAttribute('aria-pressed', !scaled)
    $('scale').setAttribute('aria-pressed', scaled)
    draw()
  }
$('save').onclick = () =>
  grouped
    ? save('atmos-system-' + state.seed + '.json', JSON.stringify(group.recipe(), null, 2))
    : save('atmos-array-' + state.seed + '.json', JSON.stringify(recipe(state), null, 2))
$('open').onclick = () => $('file').click()
$('file').onchange = async (e) => {
  try {
    const raw = JSON.parse(await e.target.files[0].text())
    if (raw.tool === 'Atmos systems') {
      group.restore(raw)
      state.base = { ...defaults, ...raw.params }
      state.seed = raw.seed
      $('study').value = 'custom'
      tab(true)
      e.target.value = ''
      return
    }
    const data = restore(raw)
    if (data.params) data.params = { ...defaults, ...data.params }
    else data.base = { ...defaults, ...data.base }
    if (grouped) tab(false)
    if (data.params) inspect(data.params, data.seed, data.block)
    else {
      state = data
      $('study').value = 'custom'
      controls()
    }
  } catch (err) {
    alert(err.message)
  }
  e.target.value = ''
}
$('guide').onclick = () => $('notes').showModal()
for (const b of document.querySelectorAll('.close')) b.onclick = () => b.closest('dialog').close()
$('inspect').onclick = () => inspect(state.base, state.seed)
function draw() {
  const ticket = ++revision
  if (grouped) {
    group.render()
    return
  }
  const { n, axes, seed } = state
  document.body.classList.toggle('methane', state.base.liquid === 'methane')
  const { panels, across } = atlas(state)
  const count = n ** axes.length
  $('count').textContent = count + ' samples'
  $('status').textContent = 'Generating 0 / ' + count
  const grid = $('atlas')
  grid.replaceChildren()
  for (const [k, v] of Object.entries({ n, across, min: n * (count > 64 ? 82 : 110) + 'px' }))
    grid.style.setProperty('--' + k, v)
  const queue = []
  let maxSize = 0,
    clear = 0
  for (const cells of panels) {
    const panel = el('div', grid, 'panel')
    if (axes.length > 2)
      el(
        'h3',
        panel,
        '',
        axes
          .slice(2)
          .map(
            (k, i) =>
              (axes.length === 3 ? fields[k].label : letters[i + 2]) + ' ' + format(k, cells[0].params[k]),
          )
          .join(' · '),
      )
    for (const { params, seed: tileSeed } of cells) {
      const cell = el('button', panel, 'cell')
      const s = column(params)
      const caption =
        axes.map((k) => fields[k].label + '  ' + format(k, params[k])).join('\n') +
        '\n' +
        s.kind +
        '  ·  ' +
        km(s.depth) +
        '\nSeed ' +
        tileSeed
      cell.setAttribute('aria-label', caption)
      const tip = $('tip')
      cell.onpointermove = (e) => {
        if (e.pointerType !== 'mouse') return
        tip.textContent = caption
        tip.hidden = false
        tip.style.left = Math.min(e.clientX + 15, innerWidth - tip.offsetWidth - 8) + 'px'
        tip.style.top = Math.min(e.clientY + 15, innerHeight - tip.offsetHeight - 8) + 'px'
      }
      cell.onpointerleave = () => (tip.hidden = true)
      cell.onclick = () => {
        tip.hidden = true
        inspect(params, tileSeed)
      }
      if (count <= 64) {
        el('span', cell, '', format(axes[0], params[axes[0]]))
        el('small', cell, '', format(axes[1], params[axes[1]]))
      }
      if (!s.depth) {
        el('em', cell, '', 'Clear')
        clear++
        continue
      }
      const canvas = el('canvas', cell)
      const drift = params.shear * s.depth * 0.1
      maxSize = Math.max(
        maxSize,
        variation(tileSeed, params).widthKm * 1480 + Math.abs(drift) + 0.38 * s.depth,
        1.08 * s.depth,
      )
      queue.push({ params, canvas, tileSeed })
    }
  }
  const size = count > 100 ? 22 : count > 36 ? 30 : 40
  const pixels = count > 100 ? 86 : count > 36 ? 125 : 192
  let done = 0
  function batch() {
    if (ticket !== revision) return
    const start = performance.now()
    while (done < queue.length && performance.now() - start < 16) {
      const { params, canvas, tileSeed } = queue[done++]
      const v = cloud(tileSeed, params, size)
      const cam = camera(v, 0.2, 0.24, scaled ? 1 : 1.05, scaled ? maxSize : 0)
      paint(
        canvas,
        render(v, light(v), cam, pixels, Math.round(pixels / 1.35), 0.8),
        pixels,
        Math.round(pixels / 1.35),
      )
    }
    $('status').textContent =
      done < queue.length
        ? 'Generating ' + (done + clear) + ' / ' + count
        : (state.varySeeds ? 'Main seed ' : 'Shared seed ') +
          seed +
          '  ·  ' +
          queue.length +
          ' cloudy  ·  ' +
          clear +
          ' clear  ·  Select a sample to inspect'
    if (done < queue.length) requestAnimationFrame(batch)
  }
  requestAnimationFrame(batch)
}

let volume, gaussians, proxy, refSun, fitSun, yaw, pitch, zoom, drag, frame, finish
function profile(s) {
  const top = s.profile.at(-1).z
  const tempLabel = (T) =>
    volume.params.liquid === 'methane' ? T.toFixed(1) + ' K' : Math.round(T - 273.15) + '°C'
  const lo = Math.min(...s.profile.map((a) => Math.min(a.T, a.ambient)))
  const hi = Math.max(...s.profile.map((a) => Math.max(a.T, a.ambient)))
  const y = (z) => 130 - (110 * z) / top
  const line = (key, color) =>
    '<polyline fill="none" stroke="' +
    color +
    '" stroke-width="2" points="' +
    s.profile.map((a) => 49 + (235 * (a[key] - lo)) / (hi - lo) + ',' + y(a.z)).join(' ') +
    '"/>'
  $('profile').innerHTML =
    '<div class="values"><b style="color:var(--parcel)">Parcel</b><b style="color:var(--ambient)">Environment</b></div><svg viewBox="0 0 300 155" role="img" aria-label="Air temperatures with altitude. Blue band shows cloud depth.">' +
    '<rect x="44" width="246" y="' +
    y(s.top) +
    '" height="' +
    (110 * s.depth) / top +
    '" fill="var(--band)"/>' +
    '<path stroke="#9caebe" fill="none" d="M44 14V130H290"/>' +
    '<g fill="currentColor"><text x="0" y="17">' +
    (top / 1000).toFixed(1) +
    'km</text><text x="30" y="130">0</text><text x="43" y="148">' +
    tempLabel(lo) +
    '</text><text x="290" y="148" text-anchor="end">' +
    tempLabel(hi) +
    '</text></g>' +
    line('ambient', 'var(--ambient)') +
    line('T', 'var(--parcel)') +
    '</svg>'
}
function inspect(params, seed, block = -1, keep = false) {
  volume = cloud(seed, params, 96)
  const s = volume.state
  const methane = params.liquid === 'methane'
  $('modal').classList.toggle('cold', methane)
  $('thermo').replaceChildren()
  for (const [key, value] of [
    [
      'Dry carrier',
      params.blend
        ? 'Custom mixture'
        : params.carrier
          ? 'Hydrogen + helium'
          : methane
            ? 'Nitrogen + argon'
            : 'Air + CO₂',
    ],
    ['Condensate', species(params)],
    ...(params.deck
      ? [
          ['Column height', heightKm(params) + ' km'],
          ['Allowed pressure', decks[params.deck].band.join('–') + ' bar'],
          [
            'Cloud pressure',
            s.depth ? pressureText(s.baseP / 100) + ' → ' + pressureText(s.topP / 100) : 'Clear',
          ],
        ]
      : []),
    ['Stellar flux', params.flux + ' W/m²'],
    ['Camera exposure', params.exposure + ' EV'],
    ['Gas density', s.density.toFixed(2) + ' kg/m³'],
    ['Stellar heating', s.power.stellar.toFixed(1) + ' W/m²'],
    ['Other heat', params.heat + ' W/m²'],
    ['Surface input', s.energy.toFixed(1) + ' J/kg'],
    ['Parcel warming', s.deltaT.toFixed(s.deltaT < 0.01 ? 4 : 2) + ' K'],
    ['Effective lift width', volume.form.widthKm.toFixed(2) + ' km'],
    ['Positive buoyancy work', s.work.toFixed(1) + ' J/kg'],
  ]) {
    const row = el('div', $('thermo'), 'values')
    el('span', row, '', key)
    el('span', row, '', value)
  }

  $('probeFloorText').textContent = pressureFed(params) ? 'Lower cloud deck' : 'Ground shadows'
  $('sample').textContent = 'Seed ' + seed + ' / 96³'
  $('name').textContent = s.kind
  $('source').textContent = s.stop + ' at ' + km(s.top)
  $('clear').textContent = s.depth ? '' : 'Clear air'
  $('stats').replaceChildren()
  for (const [label, value] of [
    [
      frozen(params) ? 'Frost point' : 'Dew point',
      methane && !frozen(params) && s.dew < 90.67
        ? 'Below limit'
        : s.dew.toFixed(1) + (methane ? ' K' : ' °C'),
    ],
    ['Saturation', km(s.base)],
    ['Depth', km(s.depth)],
  ]) {
    const box = el('div', $('stats'))
    el('b', box, '', value)
    box.append(label)
  }
  $('description').textContent = s.depth
    ? 'The shaded band runs from saturation to the modeled top. The undiluted column gives an optical depth of ' +
      s.tau.toFixed(2) +
      ' with ' +
      s.retainedPercent +
      '% of condensate retained. The 3D field thins toward the edges.'
    : 'The parcel stops before a cloud layer develops. Try more forced lift or humidity.'
  profile(s)
  $('budget').value = block
  $('sun').value = params.sun
  if (keep) {
    rebuild()
    return
  }
  $('modal').showModal()
  $('modal').scrollTop = document.querySelector('section').scrollTop = 0
  setMode(false)
  rebuild()
  reset()
}
function rebuild() {
  const method = +$('budget').value
  gaussians = method < 0 ? freeFit(volume, method === -2) : method ? fit(volume, method) : adaptive(volume)
  proxy = reconstruct(volume, gaussians)
  const [x, y, z] = banding(volume, proxy)
  $('bandsY').textContent = y.toFixed(3)
  $('bandsXZ').textContent = x.toFixed(3) + ' · ' + z.toFixed(3)
  $('primitives').textContent =
    gaussians.count.toLocaleString() +
    (gaussians.fixed ? ' vs ' + gaussians.fixed.toLocaleString() + ' (4³)' : '')
  const ref = inventory(volume),
    approx = inventory(proxy)
  const fraction = (a) =>
    a.warm_conversion_kg === null
      ? 'n/a'
      : ((100 * a.warm_conversion_kg) / (a.liquid_kg || 1)).toFixed(2) + '%'
  precipitationPanel($('fallout'), volume, save)
  $('rain').replaceChildren()
  el('div', $('rain'), 'cap', 'Original → fitted')
  for (const [label, value] of [
    ['Peak condensate', ref.peak_g_m3.toFixed(2) + ' → ' + approx.peak_g_m3.toFixed(2) + ' g/m³'],
    ['Warm conversion', fraction(ref) + ' → ' + fraction(approx)],
  ]) {
    const row = el('div', $('rain'), 'values')
    el('span', row, '', label)
    el('span', row, '', value)
  }
  el(
    'p',
    $('rain'),
    'subtle',
    ref.warm_conversion_kg === null
      ? 'The warm-air baseline excludes this mixture.'
      : 'Share of condensate converted to warm rain drops in 15 min. See precipitation for modeled delivery.',
  )
  relight()
}
function relight() {
  const sun = +$('sun').value
  volume.params.sun = sun
  showParams()
  $('angle').value = sun + '°'
  const lamp = $('probeLamp').checked
  $('probeFloor').disabled = lamp
  const source = [volume.n / 2, Math.round((volume.n - 1) * 0.55), volume.n / 2]
  refSun = lamp ? interior(volume, source) : light(volume)
  fitSun = lamp ? interior(proxy, source) : light(proxy)
  $('transmission').textContent = (100 * transmissionError(volume, refSun, fitSun)).toFixed(3) + '%'
  schedule()
}
let inside = false
function setMode(isInside) {
  inside = isInside
  $('full').setAttribute('aria-pressed', !inside)
  $('cut').setAttribute('aria-pressed', inside)
  $('sliceLabel').hidden = !inside
  document.querySelector('.hint').textContent = inside
    ? 'X–Y slice · gold traces scattered light'
    : 'Drag to orbit · Scroll to zoom'
  $('reset').hidden = inside
  stage.classList.toggle('inside', inside)
  schedule()
}
$('full').onclick = () => setMode(false)
$('cut').onclick = () => setMode(true)
$('slice').oninput = () => schedule()
function view(low) {
  if (inside) {
    const z = +$('slice').value
    $('sliceOut').textContent = (volume.origin[2] + volume.step[2] * (z + 0.5)).toFixed(0) + ' m'
    const a = slice(volume, refSun, z),
      b = slice(proxy, fitSun, z)
    // Add transparent padding to preserve the same split plane on both images.
    const w = 580,
      h = 580
    const dx = Math.max(1, Math.round(w * Math.min(1, a.ratio))),
      dy = Math.max(1, Math.round(h * Math.min(1, 1 / a.ratio)))
    for (const [id, img] of [
      ['reference', a],
      ['approx', b],
    ]) {
      const temp = document.createElement('canvas')
      paint(temp, img.pixels, volume.n)
      const dst = $(id)
      dst.width = w
      dst.height = h
      dst.getContext('2d').drawImage(temp, (w - dx) / 2, (h - dy) / 2, dx, dy)
    }
    scaleGuide(stage, volume.extent[0] * w / dx, 'm', { short: true })
    $('mae').textContent = (100 * error(a.pixels, b.pixels)).toFixed(2) + '%'
    return
  }

  const cam = camera(volume, yaw, pitch, zoom)
  scaleGuide(stage, 2 * cam.distance * Math.tan(cam.fov / 2), 'm', { short: true, focus: true })
  const size = low ? 190 : 570
  const a = render(volume, refSun, cam, size)
  const b = render(proxy, fitSun, cam, size)
  $('mae').textContent = (100 * error(a, b)).toFixed(2) + '%'
  if ($('probeFloor').checked && !$('probeLamp').checked) {
    underlay(a, volume, cam, size)
    underlay(b, proxy, cam, size)
  }
  paint($('reference'), a, size)
  paint($('approx'), b, size)
}
$('probeFloor').onchange = () => schedule()
function schedule() {
  cancelAnimationFrame(frame)
  clearTimeout(finish)
  frame = requestAnimationFrame(() => {
    view(true)
    finish = setTimeout(() => view(false), 160)
  })
}
function reset() {
  yaw = 0.18
  pitch = 0.21
  zoom = 1.05
  schedule()
}
$('budget').onchange = rebuild
$('probeLamp').onchange = relight
$('sun').oninput = () => {
  if (!volume.params.solar) relight()
  else $('angle').value = $('sun').value + '°'
}
$('sun').onchange = () => {
  if (volume.params.solar)
    inspect({ ...volume.params, sun: +$('sun').value }, volume.seed, +$('budget').value, true)
}
$('reset').onclick = reset
const stage = $('stage')
$('split').oninput = (e) => stage.style.setProperty('--cut', e.target.value + '%')
stage.onpointerdown = (e) => {
  if (inside || e.target.closest('button')) return
  drag = [e.clientX, e.clientY]
  stage.setPointerCapture(e.pointerId)
}
stage.onpointermove = (e) => {
  if (!drag) return
  yaw -= (e.clientX - drag[0]) * 0.012
  pitch = clamp(pitch + (e.clientY - drag[1]) * 0.009, -1.56, 1.56)
  drag = [e.clientX, e.clientY]
  schedule()
}
stage.onlostpointercapture = () => (drag = null)
stage.onwheel = (e) => {
  if (inside) return
  e.preventDefault()
  zoom = clamp(zoom * Math.exp(-0.001 * e.deltaY), 0.4, 4)
  schedule()
}
stage.onkeydown = (e) => {
  if (inside) return
  const index = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '-'].indexOf(e.key)
  if (index < 0) return
  e.preventDefault()
  yaw += [-0.1, 0.1, 0, 0, 0, 0][index]
  pitch = clamp(pitch + [0, 0, 0.1, -0.1, 0, 0][index], -1.56, 1.56)
  zoom = clamp(zoom + [0, 0, 0, 0, 0.1, -0.1][index], 0.4, 4)
  schedule()
}
$('modal').onclose = () => {
  cancelAnimationFrame(frame)
  clearTimeout(finish)
}
$('promote').onclick = () => {
  state.base = { ...volume.params }
  state.seed = volume.seed
  state.varySeeds = false
  $('study').value = 'custom'
  $('modal').close()
  controls()
}
$('json').onclick = () =>
  save('atmos-' + volume.seed + '.json', JSON.stringify(sampleRecipe(volume, gaussians), null, 2))
$('zip').onclick = async () => {
  const zip = $('zip')
  zip.disabled = true
  const v = { ...volume, params: { ...volume.params } }
  try {
    const data = await packet(v, gaussians, async (i, n) => {
      zip.textContent = 'Rendering ' + (i + 1) + ' / ' + n
      await new Promise((resolve) => setTimeout(resolve, 5))
    })
    save('atmos-' + v.seed + '.zip', data)
  } catch (err) {
    alert(err.message)
  } finally {
    zip.textContent = 'Export study ↓'
    zip.disabled = false
  }
}
$('data').parentElement.ontoggle = () => {
  if (!$('data').parentElement.open) return
  showParams()
}
function showParams() {
  $('data').replaceChildren()
  if (volume.params.blend) {
    for (const [k, x] of Object.entries(proportions(volume.params))) {
      const row = el('div', $('data'), 'values')
      el('span', row, '', gases[k][0])
      el('span', row, '', (100 * x).toFixed(4) + ' mol%')
    }
  }
  for (const k of keys) {
    const row = el('div', $('data'), 'values')
    el('span', row, '', controlsFor(volume.params)[k].label)
    el('span', row, '', formatted(k, volume.params[k], volume.params))
  }
}
function openCell(name) {
  const key = name === 'jupiter' ? 'jovian' : name
  const deep = Object.hasOwn(decks, key)
  const cold = name === 'coldfront'
  const study = name === 'anvil' ? 'Towering cumulus' : 'Cloud onset'
  $('study').value = deep || cold ? 'custom' : study
  const [changes, axes] = studies[study]
  const profile = deep ? deckParams(key) : cold ? frontalAir : changes
  state = { ...state, axes: [...axes], n: 3, base: { ...defaults, ...formSeeds(), solar: 30, ...profile } }
  tab(true)
  $('minutes').value = 30
  $('contrast').value = 8
  $('systemType').value = cold ? String(coldFront) : '0'
  $('systemType').dispatchEvent(new Event('change'))
  $('over').click()
  $('systems').scrollTop = 0
  $('tilt').value = cold ? 0 : 65
  $('tilt').dispatchEvent(new Event('input'))
}
for (const name of ['anvil', 'jupiter', 'coldfront'])
  $(name).onclick = (e) => {
    e.preventDefault()
    history.replaceState(null, '', '#' + name)
    openCell(name)
  }
preset('Cloud onset')
function openCellHash() {
  if (
    Object.hasOwn(decks, location.hash.slice(1)) ||
    ['#anvil', '#isolated', '#jupiter', '#coldfront'].includes(location.hash)
  )
    openCell(location.hash.slice(1))
}
openCellHash()
window.addEventListener('hashchange', openCellHash)
if (['#systems', '#front'].includes(location.hash)) {
  tab(true)
  if (location.hash === '#front') {
    $('systemType').value = '5'
    $('systemType').dispatchEvent(new Event('change'))
  }
}
if (location.hash === '#lift35') inspect({ ...state.base, rh: 35, lapse: 9.5, lift: 4 }, state.seed)
if (location.hash === '#atmosphere') $('makeMix').click()

if (location.hash === '#rain') inspect({ ...state.base, rh: 94, lapse: 8, lift: 3, temp: 29 }, state.seed)
if (location.hash === '#methaneRain')
  inspect({ ...state.base, ...titan, rh: 100, lift: 4, temp: 100 }, state.seed)
if (['#rain', '#methaneRain'].includes(location.hash))
  requestAnimationFrame(() => $('fallout').scrollIntoView({ block: 'center' }))
