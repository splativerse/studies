import { hosts } from './lichen.js'
import { materials } from '../../materials/ui.js'
import { ground, plantSurfaces, plantBed } from './surfaces.js'
import { Box3, Group, Vector3 } from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import {
  defaults,
  conditions,
  fields,
  genes,
  world,
  keys,
  studies,
  format,
  spectra,
  pigments,
  express,
} from './model.js'
import { layout, arrayJSON, restore, resolutions } from './array.js'
import { grow } from './grow.js'
import { addGrass, grassPatch, prairieGrass } from './prairie.js'
import { meshPlant, meshDrops } from './mesh.js'
import { stand } from './stand.js'
import { litter } from './litter.js'
import { thumbnail, viewer } from './render.js'

const $ = (id) => document.getElementById(id)
const icons = {
  close: 'M6 6L18 18M6 18L18 6',
  folder: 'M2 19V5H9L12 8H22V19Z',
  dice: 'M4 3H20Q21 3 21 5V19Q21 21 19 21H5Q3 21 3 19V5Q3 3 4 3M8 8h.4M12 12h.4M16 16h.4',
  box: 'M12 2L22 7V17L12 22L2 17V7ZM2 7L12 12L22 7M12 12V22',
  book: 'M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20',
  download: 'M12 3V15M7 10L12 15L17 10M4 16V20H20V16',
  reset: 'M3 4V10H9M3 10A9 9 0 1 1 5 18',
}
for (const el of document.querySelectorAll('i[data-icon]'))
  el.innerHTML =
    '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="' +
    icons[el.dataset.icon] +
    '"/></svg>'
const pct = (x) => Math.round(x * 100) + '%'
const option = (k, text = k) => '<option value="' + k + '">' + text + '</option>'
const badge = (i) => '<b class="badge b' + i + '">' + 'XYZUVWST'[i] + '</b>'
const row = (a, b) => '<div class="row"><span>' + a + '</span><span>' + b + '</span></div>'
let state = { seed: 1729, base: { ...defaults }, axes: [...studies['Growth forms'][1]], n: 4 }
let common = false,
  revision = 0,
  timer
$('study').innerHTML =
  Object.keys(studies)
    .map((k) => option(k))
    .join('') + '<option disabled>Custom</option>'
$('study').onchange = () => {
  const [params, axes] = studies[$('study').value]
  state = {
    seed: state.seed,
    base: { ...defaults, ...params },
    axes: [...axes],
    n: axes.length === 2 ? resolutions(axes).at(-1) : 4,
  }
  setup()
}
$('mode').onchange = () => {
  const d = +$('mode').value
  state.axes = d === 8 ? Object.keys(world) : [...new Set([...state.axes, ...keys])].slice(0, d)
  state.n = d === 2 ? 8 : d === 3 ? 4 : 2
  setup()
}
$('steps').onchange = () => {
  state.n = +$('steps').value
  render()
}
$('seed').onchange = () => {
  const el = $('seed')
  if (el.value !== '' && el.validity.valid) state.seed = +el.value
  el.value = state.seed
  render()
}
$('random').onclick = () => {
  state.seed = crypto.getRandomValues(new Uint32Array(1))[0]
  $('seed').value = state.seed
  render()
}
for (const k of ['fit', 'scale'])
  $(k).onclick = () => {
    common = k === 'scale'
    $('fit').ariaPressed = String(!common)
    $('scale').ariaPressed = String(common)
    render()
  }
function setup() {
  if (!resolutions(state.axes).includes(state.n)) state.n = 4
  $('seed').value = state.seed
  const d = state.axes.length
  $('mode').value = d
  $('steps').innerHTML = resolutions(state.axes)
    .map((n) => option(n, n + ' per axis'))
    .join('')
  $('steps').value = state.n
  $('axes').replaceChildren()
  for (const [i, k] of state.axes.entries()) {
    const field = document.createElement('label')
    field.innerHTML =
      badge(i) +
      '<select aria-label="Axis ' +
      (i + 1) +
      '">' +
      [world, genes, conditions]
        .map(
          (set, j) =>
            '<optgroup label="' +
            ['Habitat', 'Inherited', 'Seasons & dieback'][j] +
            '">' +
            Object.keys(set)
              .map((key) => option(key, fields[key].label))
              .join('') +
            '</optgroup>',
        )
        .join('') +
      '</select>'
    const sel = field.lastElementChild
    sel.value = k
    sel.onchange = () => {
      const swap = state.axes.indexOf(sel.value)
      if (swap >= 0) state.axes[swap] = k
      state.axes[i] = sel.value
      setup()
    }
    $('axes').append(field)
  }
  $('legend').innerHTML = state.axes
    .slice(0, 3)
    .map((k, i) => '<span>' + badge(i) + fields[k].label + ' ' + ['→', '↓', '↗'][i] + '</span>')
    .join('')
  $('controls').replaceChildren()
  for (const [title, set] of [
    ['Seasons & dieback', conditions],
    ['Habitat', world],
    ['Inherited traits', genes],
  ]) {
    const section = document.createElement('details')
    section.open = set !== conditions || state.axes.some((k) => k in conditions)
    section.innerHTML = '<summary>' + title + '</summary>'
    for (const [key, { label, hint, items, min, max }] of Object.entries(set)) {
      const el = document.createElement('label')
      el.className = 'control'
      const axis = state.axes.indexOf(key)
      el.title = hint + (axis >= 0 ? ' · Only sets the base specimen on this axis' : '')
      el.innerHTML =
        label +
        (axis >= 0 ? ' · ' + 'XYZUVWST'[axis] : '') +
        (items
          ? '<select>' + items.map((k) => option(k)).join('') + '</select>'
          : '<span></span><input type="range" min="' +
            min +
            '" max="' +
            max +
            '" step="' +
            (key === 'stature' ? 0.001 : key === 'tilt' || key === 'gravity' ? 0.01 : 1) +
            '">')
      const input = el.lastElementChild
      input.value = state.base[key]
      const update = () => {
        if (!items) input.previousElementSibling.textContent = format(key, state.base[key])
      }
      update()
      input.oninput = () => {
        state.base[key] = items ? input.value : +input.value
        $('study').value = 'Custom'
        update()
        if (axis < 0) {
          revision++
          clearTimeout(timer)
          timer = setTimeout(render, 150)
        }
      }
      section.append(el)
    }
    $('controls').append(section)
  }
  render()
}

function render() {
  clearTimeout(timer)
  const run = ++revision
  $('status').textContent = 'Growing…'
  const { cells, across, tiles } = layout(state)
  const { seed, n, axes } = state
  const grid = $('grid')
  grid.replaceChildren()
  $('scroll').scrollTo(0, 0)
  $('tooltip').hidden = true
  $('count').textContent = cells.length + ' specimens'
  grid.style.setProperty('--across', across)
  grid.style.setProperty('--n', n)
  grid.style.setProperty('--width', Math.max(n * 84, axes.length > 6 ? 218 : 170) + 'px')
  const height = Math.max(
    81,
    Math.min(
      170,
      Math.floor((($('scroll').clientHeight || 690) + 16) / Math.ceil(tiles / across) / n - 55 / n),
    ),
  )
  grid.style.setProperty('--height', height + 'px')
  let panel
  const list = []
  const scale = common
    ? Math.max(...cells.map((c) => express(c.params).reach)) *
      Math.max(2.7, (4.5 * height) / Math.max(80, grid.clientWidth / (n * across)))
    : 0
  for (const [i, cell] of cells.entries()) {
    const { params, row, col } = cell
    if (i % (n * n) === 0) {
      panel = document.createElement('div')
      panel.className = 'panel'
      const id = String(i / n / n + 1).padStart(2, '0')
      const title =
        axes.length === 2
          ? fields[axes[0]].label + ' × ' + fields[axes[1]].label
          : axes.length === 3
            ? fields[axes[2]].label + ' &nbsp; ' + format(axes[2], params[axes[2]])
            : axes
                .slice(2)
                .map((k, j) => 'ZUVWST'[j] + (cell.coordinates[j + 2] + 1))
                .join(' ')
      panel.innerHTML = '<div class="slice-title">' + title + '<small>' + id + '</small></div>'
      grid.append(panel)
    }
    const name = (row >= 26 ? 'A' : '') + String.fromCharCode(65 + (row % 26)) + (col + 1)
    const tile = document.createElement('button')
    tile.className = 'tile'
    tile.dataset.label = name
    tile.setAttribute('aria-label', 'Inspect ' + name)
    const desc = axes.map((k) => fields[k].label + '  ' + format(k, params[k])).join('\n')
    tile.onpointermove = (e) => {
      if (e.pointerType === 'touch') return
      const tip = $('tooltip')
      tip.hidden = false
      tip.textContent = desc
      tip.style.left = Math.min(innerWidth - tip.offsetWidth - 6, e.clientX + 16) + 'px'
      tip.style.top = Math.min(innerHeight - tip.offsetHeight - 6, e.clientY + 16) + 'px'
    }
    tile.onpointerleave = () => ($('tooltip').hidden = true)
    tile.onclick = () => inspect(params, name)
    const canvas = document.createElement('canvas')
    tile.append(canvas)
    panel.append(tile)
    list.push({ canvas, params })
  }
  const w = Math.max(80, list[0].canvas.parentElement.clientWidth)
  let i = 0
  function batch() {
    if (revision !== run) return
    const t = performance.now()
    do {
      const { canvas, params } = list[i++]
      const density = Math.min(2, 320 / Math.max(w, height))
      canvas.width = w * density
      canvas.height = height * density
      try {
        const size = thumbnail(canvas, seed, params, scale)
        canvas.parentElement.dataset.size = size
        canvas.parentElement.setAttribute(
          'aria-label',
          'Inspect ' + canvas.parentElement.dataset.label + ' · ' + size,
        )
      } catch (error) {
        $('status').textContent =
          'Rendering failed. Check that your browser supports WebGL 2. ' + error.message
        return
      }
    } while (i < list.length && performance.now() - t < 24)
    $('status').textContent =
      i < list.length
        ? 'Growing ' + i + ' of ' + list.length + '…'
        : 'Select any specimen to inspect its structure in 3D.'
    if (i < list.length) requestAnimationFrame(batch)
  }
  requestAnimationFrame(batch)
}
let ui,
  selected,
  model,
  mode = 'Solo',
  blades = true
function inspect(params, id) {
  $('tooltip').hidden = true
  selected = { ...params }
  $('cell').textContent = 'Seed ' + state.seed
  $('specimen').textContent = id ? 'Specimen ' + id : 'Base specimen'
  $('phase').value = params.orbit
  $('regrowth').value = params.regrowth
  $('bloom').value = params.bloom
  for (const [id, key] of Object.entries({
    plantAge: 'age',
    keepBranches: 'retention',
    growthMode: 'lifecycle',
    fate: 'fate',
  }))
    $(id).value = selected[key]
  const mat = hosts.includes(selected.extension)
  if (mat) {
    showHost = true
    mode = 'Solo'
    $('age').value = 0
  }
  $('matControls').hidden = !mat
  $('matHost').value = selected.extension
  for (const id of ['community', 'floor', 'dropCounts']) $(id).hidden = mat
  $('showDrops').parentElement.hidden = mat
  $('keepBranches').hidden = mat
  $('keepBranches').previousElementSibling.hidden = mat
  $('viewer').showModal()
  $('viewer').scrollTop = 0
  ui ??= viewer($('stage'))
  refresh()
  $('viewer').querySelector('section').scrollTop = 0
}
function refresh(preserve = false) {
  const seed = state.seed,
    p = selected
  const showResponse = $('response').firstElementChild?.open
  $('params').innerHTML = keys.map((k) => row(fields[k].label, format(k, p[k]))).join('')
  const patch = mode === 'Solo' ? null : stand(seed, p, mode, $('shelter').checked)
  const members = patch?.members || [{ seed, params: p, x: 0, z: 0 }]
  const years = +$('age').value
  const settings = {
    mode,
    shelter: $('shelter').checked,
    years,
    decay: $('decay').checked,
    woodDecay: +$('woodDecay').value / 100,
  }
  $('gravity').value = p.gravity
  $('gravityOut').textContent = p.gravity + ' g'
  $('years').textContent = years + ' yr'
  $('capacity').textContent = pct(settings.woodDecay)
  $('woodDecay').disabled = !settings.decay
  model = new Group()
  model.name = 'Plantae study'
  model.userData = { version: 1, seed, parameters: p, settings }
  let focal
  const ledger = []
  const floorMembers = []
  for (const [i, m] of members.entries()) {
    const plant = grow(m.seed, m.params, m.site)
    const group = meshPlant(plant, i !== 0)
    group.name = i ? 'Neighbor ' + i : 'Focal'
    group.position.set(m.x, 0, m.z)
    model.add(group)
    if (!i) {
      focal = plant
      const dimensions = new Box3()
        .setFromObject(plant.mat ? group.getObjectByName('Thallus') : group)
        .getSize(new Vector3())
      const height = plant.mat ? Math.max(...dimensions.toArray()) : dimensions.y
      $('metrics').innerHTML = [
        [format('stature', height < 1 ? height : +height.toPrecision(3)), plant.mat ? 'Mat span' : 'Height'],
        [plant.axes.length, plant.mat ? 'Branches' : 'Shoots'],
        plant.mat
          ? [plant.mat.discs.length, 'Discs']
          : [plant.leaves.length, plant.foliage && plant.foliage.kind !== 'fan' ? 'Sprays' : 'Blades'],
      ]
        .map(([a, b]) => '<span><b>' + a + '</b>' + b + '</span>')
        .join('')
    }
    if (!years && (plant.shed.leaves.length || plant.shed.axes.length)) {
      const drops = meshDrops(plant, i !== 0)
      drops.position.copy(group.position)
      model.add(drops)
    }
    const { pools, fallen } = litter(plant, years, settings.decay, settings.woodDecay)
    floorMembers.push({ plant, pools })
    pools.forEach((a, i) => {
      if (!ledger[i]) ledger[i] = { name: a.name, surface: 0, buried: 0, decayed: 0 }
      for (const k of ['surface', 'buried', 'decayed']) ledger[i][k] += a[k]
    })
    if (years) {
      const detritus = meshPlant(fallen, true)
      detritus.name = 'Detritus'
      detritus.position.copy(group.position)
      model.add(detritus)
    }
  }
  const prairie = patch && prairieGrass(p, focal.env)
  $('grassControl').hidden = !prairie
  let grass
  if (prairie) {
    settings.grassDensity = +$('grassDensity').value
    $('grassValue').textContent = settings.grassDensity + '%'
    const plants = floorMembers.map((m) => m.plant)
    const sources = members.map(({ x, z }, index) => ({
      index,
      x,
      z,
      reach: plants[index].env.reach,
      water: plants[index].env.water,
    }))
    grass = grassPatch(seed, patch.side, sources, settings.grassDensity)
    model.userData.groundSide = patch.side
    addGrass(model, plants, grass)
  }
  model.userData.ground = plantBed(floorMembers, settings)
  if (grass) {
    model.userData.ground.grass = grass
    model.userData.ground.groundSide = patch.side
  }
  model.userData.detritus = ledger
  model.userData.condition = focal.condition
  model.userData.life = focal.life
  const event = focal.life
  const continuing = p.lifecycle === 'Continued growth'
  $('stageName').textContent = event.stage + ' · ' + p.age + '%'
  $('fateRow').hidden = continuing || !!focal.mat
  $('keepPercent').textContent = p.retention + '%'
  $('milestones').children[3].textContent = continuing ? 'Larger' : 'Decline'
  $('milestones').children[4].textContent = continuing ? 'Late' : 'End'
  for (const b of $('milestones').children) b.ariaPressed = String(+b.value === p.age)
  $('dropCounts').textContent =
    'Shed · ' +
    [
      [event.leaves, 'leaf', 'leaves'],
      [event.sticks, 'stick', 'sticks'],
      [event.branches, 'branch', 'branches'],
    ]
      .map(([n, a, b]) => n + ' ' + (n === 1 ? a : b))
      .join(' · ')
  $('fateNote').textContent =
    (continuing
      ? 'New growth continues as older shoots shed.'
      : 'Durability ' +
        pct(event.durability) +
        ' · ' +
        event.fate +
        ' · ' +
        pct(event.retention) +
        ' retention at decline.') +
    (years ? ' Showing accumulated detritus. Set years to zero for individual drops.' : '')

  const fans = model.children[0].userData.fronds
  const f = focal.foliage
  const dim = (m) =>
    m >= 1 ? +m.toFixed(2) + ' m' : m < 0.01 ? +(m * 1000).toFixed(1) + ' mm' : +(m * 100).toFixed(1) + ' cm'
  const measures = []
  if (fans?.length) {
    const live = fans.filter((f) => !f.dry)
    const mid = (k) => live.map((f) => f[k]).sort((a, b) => a - b)[Math.floor(live.length / 2)]
    if (live.length && f?.name === 'Coconut palm')
      measures.push('Frond ' + dim(mid('length')), 'Span ' + dim(mid('span')))
    else if (live.length) measures.push('Fan span ' + dim(mid('span')), 'Petiole ' + dim(mid('petiole')))
    measures.push(live.length + ' live · ' + (fans.length - live.length) + ' dry')
  } else if (focal.leaves.length) {
    const label =
      p.extension === 'Pinnate fern'
        ? 'Pinna'
        : !f
          ? 'Blade'
          : f.kind === 'needle'
            ? 'Needle'
            : f.kind === 'palmate'
              ? 'Leaflet'
              : f.kind === 'fan'
                ? 'Fan blade'
                : 'Leaf'
    const lengths = focal.leaves.map((l) => l.len).sort((a, b) => a - b)
    measures.push(label + ' ≈ ' + dim(lengths[Math.floor(lengths.length / 2)]))
    if (f?.kind === 'needle') measures.push('Finer sprays grouped')
  }
  if (focal.organs.length && p.reproduction === 'Nuts') {
    const sizes = focal.organs.map((o) => o.size * 1.01)
    measures.push('Nuts ' + dim(Math.min(...sizes)) + ' – ' + dim(Math.max(...sizes)))
  }
  $('organScale').textContent = measures.join(' · ')
  model.userData.foliage = f ?? null
  if (focal.mat) {
    for (const [id, key] of matFields) {
      $(id).value = p[key]
      $(id + 'Out').textContent = p[key] + '%'
    }
    $('fateNote').textContent =
      'A continuous thallus follows the host surface. Raise upright growth to extend the branching tufts. The host exports as a separate mesh.'
    $('stageName').textContent = event.stage + ' · ' + p.age + '%'
  }
  const { daylight, temp, flush, bloom } = focal.env.season
  const showFlush = !focal.mat && p.deciduous > 0 && p.blade > 0
  const showBloom = !focal.mat && p.reproduction === 'Flowers'
  $('flushRow').hidden = !showFlush
  $('bloomRow').hidden = !showBloom
  $('flushValue').textContent = p.regrowth + '%'
  $('bloomValue').textContent = p.bloom + '%'
  $('renewal').innerHTML =
    (showFlush ? row('Leaf flush', pct(flush) + ' · ' + focal.condition.pending + ' unopened') : '') +
    (showBloom
      ? row(
          'Flowers',
          focal.organs.length ? focal.organs.length + ' sites · ' + pct(bloom) + ' open' : 'None open',
        )
      : '')
  const { state: label, attached, dropped } = focal.condition
  $('phaseValue').textContent = p.orbit + '°'
  $('life').innerHTML =
    row('<b>' + label + '</b>', daylight.toFixed(1) + ' h daylight') +
    row('Seasonal temperature', temp.toFixed(1) + ' °C') +
    row('Dead lateral shoots', attached + ' held · ' + dropped + ' shed')

  $('ledger').innerHTML =
    '<p>Whole patch · volume proxy (m³)</p><table><tr><th></th><th>Surface</th><th>Buried</th><th>Decay</th></tr>' +
    ledger
      .map(
        (r) =>
          '<tr><th>' +
          r.name +
          '</th>' +
          ['surface', 'buried', 'decayed']
            .map((k) => '<td>' + Number(r[k].toPrecision(2)) + '</td>')
            .join('') +
          '</tr>',
      )
      .join('') +
    '</table>'
  const e = focal.env
  model.userData.scale = {
    gravityG: e.gravity,
    earthReachM: e.earthReach,
    reachM: e.reach,
    hydraulicLimitM: e.hydraulicLimit,
  }
  if (!focal.mat)
    $('life').innerHTML +=
      row('Axis at 1 g', format('stature', +e.earthReach.toPrecision(3))) +
      row('Axis at ' + p.gravity + ' g', format('stature', +e.reach.toPrecision(3)))
  $('neighbors').hidden = !patch
  if (patch)
    $('effects').textContent =
      (grass ? '9 founders · ' + grass.length + ' extra clumps · founder canopy ' : '9 plants · ') +
      pct(patch.cover) +
      ' light intercepted · focal light ' +
      pct(e.usable / (e.match * p.light)) +
      ' · growth change ' +
      (patch.delta > 0 ? '+' : '') +
      Math.round(100 * patch.delta) +
      ' points vs solo'
  $('response').innerHTML =
    '<details><summary>Growth ' +
    pct(e.energy) +
    ' · Light match ' +
    pct(e.match) +
    '</summary>' +
    '<table><tr><th>nm</th><th>Flux share</th><th>Response</th></tr>' +
    ['400–500', '500–600', '600–700', '700–750']
      .map(
        (band, i) =>
          '<tr><th>' +
          band +
          '</th><td>' +
          pct(spectra[p.spectrum][i]) +
          '</td><td>' +
          pct(pigments[p.pigment][0][i]) +
          '</td></tr>',
      )
      .join('') +
    '</table>' +
    row('Water availability', pct(e.water)) +
    row('Weighted flux', Math.round(e.usable) + ' µmol/m²/s') +
    '</details>'
  if (focal.organs.length)
    $('response').insertAdjacentHTML('beforeend', row(p.reproduction, focal.organs.length + ' sites'))
  $('response').firstElementChild.open = !!showResponse
  for (const b of $('community').children) b.ariaPressed = String(b.textContent === mode)
  visibility()
  ui.show(model, preserve === true)
}
function visibility() {
  const mat = hosts.includes(selected.extension)
  model.traverse((o) => {
    if (o.name === 'Substrate') o.visible = showHost
    if (o.name === 'Shed material' || o.name === 'Detritus') o.visible = $('showDrops').checked
    if (o.name === 'Blades' && o.parent.name !== 'Detritus') o.visible = blades
  })
  $('skeleton').textContent = mat
    ? showHost
      ? 'Hide host'
      : 'Show host'
    : blades
      ? 'Hide blades'
      : 'Show blades'
}
for (const [id, key] of [
  ['growthMode', 'lifecycle'],
  ['fate', 'fate'],
]) {
  $(id).innerHTML = fields[key].items.map((k) => option(k)).join('')
  $(id).onchange = () => {
    selected[key] = $(id).value
    refresh($('lockView').checked)
  }
}
let showHost = true
const matFields = [
  ['matSpread', 'spread'],
  ['matHabit', 'habit'],
  ['matForks', 'forks'],
]
$('matHost').onchange = () => {
  selected.extension = $('matHost').value
  showHost = true
  refresh()
}
for (const [id, key] of matFields)
  $(id).oninput = () => {
    selected[key] = +$(id).value
    refresh($('lockView').checked)
  }
$('gravity').oninput = () => {
  selected.gravity = +$('gravity').value
  refresh($('lockView').checked)
}
let pendingAge
function updateAge() {
  cancelAnimationFrame(pendingAge)
  pendingAge = requestAnimationFrame(() => {
    selected.age = +$('plantAge').value
    selected.retention = +$('keepBranches').value
    refresh($('lockView').checked)
  })
}
$('plantAge').oninput = $('keepBranches').oninput = updateAge
for (const b of $('milestones').children)
  b.onclick = () => {
    cancelAnimationFrame(pendingAge)
    $('plantAge').value = b.value
    selected.age = +b.value
    refresh($('lockView').checked)
  }
$('showDrops').onchange = () => {
  visibility()
  ui.draw()
}
for (const b of $('community').children)
  b.onclick = () => {
    mode = b.textContent
    refresh()
  }
$('grassDensity').oninput = () => ($('grassValue').textContent = $('grassDensity').value + '%')
for (const id of ['shelter', 'age', 'decay', 'woodDecay', 'grassDensity']) $(id).onchange = refresh
for (const [id, key] of Object.entries({ phase: 'orbit', regrowth: 'regrowth', bloom: 'bloom' }))
  $(id).oninput = () => {
    selected[key] = +$(id).value
    refresh(true)
  }
$('skeleton').onclick = () => {
  if (hosts.includes(selected.extension)) showHost = !showHost
  else blades = !blades
  visibility()
  ui.draw()
}
$('reset').onclick = () => ui.fit()
$('inspect').onclick = () => inspect(state.base)
$('openLife').onclick = () => inspect({ ...state.base, age: 76 }, '· Lifecycle')
$('theory').onclick = () => $('notes').showModal()
for (const el of document.querySelectorAll('.close')) el.onclick = () => el.closest('dialog').close()
$('viewer').onclose = () => {
  cancelAnimationFrame(pendingAge)
  ui.clear()
  model = null
}
$('base').onclick = () => {
  state.base = selected
  $('study').value = 'Custom'
  $('viewer').close()
  setup()
}
function save(blob, name) {
  const a = document.createElement('a')
  a.download = 'plantae-' + state.seed + '-' + name
  a.href = URL.createObjectURL(blob)
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
}
const json = (obj) => new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' })
$('json').onclick = () => save(json(model.userData), 'specimen.json')
$('save').onclick = () => save(json(arrayJSON(state)), 'atlas.json')
$('glb').onclick = async () => {
  const btn = $('glb')
  btn.disabled = true
  try {
    const data = await new GLTFExporter().parseAsync(model, { binary: true, onlyVisible: false })
    save(new Blob([data], { type: 'model/gltf-binary' }), 'study.glb')
  } finally {
    btn.disabled = false
  }
}
$('load').onclick = () => $('file').click()
$('file').onchange = async (e) => {
  if (!e.target.files.length) return
  try {
    const data = JSON.parse(await e.target.files[0].text())
    state = restore(data)
    $('study').value = 'Custom'
    setup()
    if (data.parameters) {
      const s = data.settings || {}
      mode = ['Solo', 'Stand', 'Mixed'].includes(s.mode) ? s.mode : 'Solo'
      $('grassDensity').value = s.grassDensity ?? 100
      $('age').value = s.years ?? 0
      $('woodDecay').value = (s.woodDecay ?? 1) * 100
      $('shelter').checked = s.shelter !== false
      $('decay').checked = s.decay !== false
      $('floor').open = +$('age').value > 0
      inspect(state.base)
    }
  } catch (err) {
    alert('Cannot open study. ' + err.message)
  }
  e.target.value = ''
}
setup()
const focus = new Map([
  ['#renewal', 'Spring renewal'],
  ['#prairie', 'Prairie grass'],
  ['#palm', 'Fan palm'],
  ['#pine', 'Open pine'],
  ['#lichen', 'Lichen mat'],
  ['#fern', 'Pinnate fern'],
  ['#cushion', 'Cushion plant'],
  ['#rosette', 'Desert rosette'],
  ['#kelp', 'Kelp bed'],
]).get(location.hash)
if (focus) {
  $('study').value = focus
  $('study').onchange()
  if (focus === 'Prairie grass') mode = 'Mixed'
  inspect(state.base, '· ' + focus)
}
if (location.hash === '#lifecycle') {
  $('study').value = 'Plant lifecycles'
  $('study').onchange()
  inspect({ ...state.base, age: 76 }, '· Lifecycle')
}

if (location.hash.startsWith('#botanist=')) {
  try {
    const recipe = JSON.parse(decodeURIComponent(location.hash.slice(10)))
    state = restore({ version: recipe.version, seed: recipe.seed, parameters: recipe.parameters })
    $('study').value = 'Custom'
    setup()
    inspect(state.base, '· Botanist')
  } catch {
    alert('Unable to load this Botanist specimen.')
  }
}

const showTextures = materials()
function showSurfaces(p, scene) {
  const plant = grow(state.seed, p)
  const surfaces = plantSurfaces(p, plant)
  const bed = scene?.userData.ground ?? plantBed([{ plant }])
  showTextures([bed, ...surfaces.slice(0, 2), ...(plant.mat ? [] : [ground(p)])], state.seed, () =>
    scene ? { object: scene } : { object: meshPlant(plant, true), owned: true },
  )
}
$('textures').onclick = () => showSurfaces(state.base)
$('sampleTextures').onclick = () => showSurfaces(selected, model)
if (location.hash === '#textures') $('textures').click()
