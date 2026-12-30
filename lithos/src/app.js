import { zipSync } from 'three/addons/libs/fflate.module.js'
import { materials } from '../../materials/ui.js'
import { bedSurfaces } from './surfaces.js'
import { Vector3 } from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { defaults, derive, fields, format, grade, keys, origins, sample, studies } from './model.js'
import { atlas, choices, recipe, restore } from './atlas.js'
import { specimen, deposit, measure } from './rock.js'
import { thumbnail, viewer } from './render.js'

const $ = (id) => document.getElementById(id)
const axisNames = 'XYZUVWST'
const badge = (i) => '<b class="badge b' + i + '">' + axisNames[i] + '</b>'
const row = (a, b) => '<div class="values"><span>' + a + '</span><span>' + b + '</span></div>'
const options = (sel, items, value) => {
  sel.replaceChildren(...items.map(([k, name]) => new Option(name, k)))
  sel.value = value
}
const names = (items) => items.map((k) => [k, k])
const pct = (x) => Math.round(100 * x) + '%'
let state,
  common = false,
  revision = 0,
  timer
const groups = [
  ['Parent material', ['world', 'material', 'origin', 'size']],
  ['Structure', ['form', 'fabric', 'joints', 'bedding', 'pores']],
  ['Weathering', ['exposure', 'transport', 'wind', 'stress', 'solution', 'impact']],
]
function choose(name) {
  const [params, axes] = studies[name]
  const survey = ['World survey', 'Birth & erosion'].includes(name)
  state = { seed: state?.seed ?? 1729, base: { ...defaults, ...params }, axes: [...axes], n: 4, survey }
  setup()
}
options($('study'), names([...Object.keys(studies), 'Custom']), 'World survey')
$('study').lastElementChild.disabled = true
$('study').onchange = () => choose($('study').value)
$('mode').onchange = () => {
  const value = $('mode').value
  state.survey = value === 'survey'
  const d = Number(value)
  if (state.survey) state.axes = ['world', 'exposure']
  else
    state.axes = [
      ...new Set([...state.axes, 'form', 'joints', 'bedding', 'transport', 'stress', 'wind', ...keys]),
    ].slice(0, d)
  state.n = d >= 6 ? 2 : 4
  setup()
}
$('n').onchange = () => {
  state.n = +$('n').value
  draw()
}
$('seed').onchange = () => {
  const el = $('seed')
  if (el.value !== '' && el.validity.valid) state.seed = +el.value
  el.value = state.seed
  draw()
}
$('roll').onclick = () => {
  state.seed = crypto.getRandomValues(new Uint32Array(1))[0]
  $('seed').value = state.seed
  draw()
}
for (const k of ['fit', 'scale'])
  $(k).onclick = () => {
    common = k === 'scale'
    $('fit').ariaPressed = String(!common)
    $('scale').ariaPressed = String(common)
    draw()
  }

function setup() {
  const { seed, n, axes, base, survey } = state
  $('seed').value = seed
  $('mode').value = survey ? 'survey' : axes.length
  $('n').hidden = survey
  options(
    $('n'),
    choices(axes).map((x) => [x, x + ' per axis']),
    n,
  )
  $('axes').replaceChildren()
  for (const [i, k] of axes.entries()) {
    const label = document.createElement('label')
    label.innerHTML = badge(i)
    const select = document.createElement('select')
    select.setAttribute('aria-label', 'Axis ' + axisNames[i])
    const list = survey && i === 0 ? ['world', 'origin'] : keys.filter((key) => !survey || key !== axes[0])
    options(
      select,
      list.map((key) => [key, fields[key].label]),
      k,
    )
    select.onchange = () => {
      const other = axes.indexOf(select.value)
      if (other >= 0) axes[other] = survey ? 'exposure' : k
      axes[i] = select.value
      setup()
    }
    label.append(select)
    $('axes').append(label)
  }
  $('legend').innerHTML = axes
    .slice(0, 3)
    .map((k, i) => '<span>' + badge(i) + fields[k].label + ' ' + ['→', '↓', '↗'][i] + '</span>')
    .join('')
  $('scope').textContent = 'Axes span their full range. Their sliders set the base sample only.'
  $('fields').replaceChildren()
  for (const [title, list] of groups) {
    const section = document.createElement('details')
    section.open = true
    section.innerHTML = '<summary>' + title + '</summary>'
    for (const key of list) {
      const f = fields[key],
        tag = axisNames[axes.indexOf(key)]
      const label = document.createElement('label')
      label.title = f.hint
      label.textContent = f.label + (tag ? ' · ' + tag : '')
      const el = document.createElement(f.items ? 'select' : 'input')
      const out = document.createElement('output')
      if (f.items) options(el, names(f.items), base[key])
      else {
        label.append(out)
        el.type = 'range'
        el.max = f.log ? 1000 : 100
        el.value = f.log ? (Math.log(base[key] / f.min) / Math.log(f.max / f.min)) * 1000 : base[key]
        out.textContent = format(key, base[key])
      }
      el.oninput = () => {
        base[key] = f.items ? el.value : sample(key, el.value / el.max)
        out.textContent = format(key, base[key])
        $('study').value = 'Custom'
        if (!axes.includes(key)) {
          revision++
          clearTimeout(timer)
          timer = setTimeout(draw, 150)
        }
      }
      label.append(el)
      section.append(label)
    }
    $('fields').append(section)
  }
  draw()
}
function draw() {
  clearTimeout(timer)
  const token = ++revision
  const { axes, n, seed, survey } = state
  const { panels, across } = atlas(state)
  const grid = $('atlas'),
    queue = []
  grid.replaceChildren()
  $('status').textContent = 'Rendering…'
  $('scroll').scrollTo(0, 0)
  $('tip').hidden = true
  const height = Math.max(
    81,
    Math.min(
      170,
      Math.floor((($('scroll').clientHeight || 720) / Math.ceil(panels.length / across) - 55) / n),
    ),
  )
  grid.style.setProperty('--height', height + 'px')
  grid.style.setProperty('--n', n)
  grid.style.setProperty('--across', across)
  grid.style.setProperty('--min', Math.max(n * (survey ? 103 : 84), 190) + 'px')
  for (const [i, cells] of panels.entries()) {
    const panel = document.createElement('div')
    panel.className = 'panel'
    if (survey) {
      for (const c of cells.slice(0, n)) {
        const title = document.createElement('div')
        title.className = 'column'
        title.textContent = c?.params[axes[0]] || '—'
        panel.append(title)
      }
    } else {
      const h = document.createElement('h3')
      h.textContent =
        axes.length === 2
          ? axes.map((k) => fields[k].label).join(' × ')
          : axes.length === 3
            ? fields[axes[2]].label + ' · ' + format(axes[2], cells[0].params[axes[2]])
            : axes
                .slice(2)
                .map((k, j) => axisNames[j + 2] + ' ' + format(k, cells[0].params[k]))
                .join('   ')
      panel.append(h)
    }
    for (const cell of cells) {
      if (!cell) {
        panel.append(document.createElement('div'))
        continue
      }
      const { row: r, col, params } = cell
      const id = (r >= 26 ? 'A' : '') + String.fromCharCode(65 + (r % 26)) + (col + 1)
      const button = document.createElement('button')
      const canvas = document.createElement('canvas')
      button.className = 'cell'
      button.dataset.id = id
      const title = axes.map((k) => fields[k].label + '  ' + format(k, params[k])).join('\n')
      button.setAttribute('aria-label', 'Inspect ' + id + ' ' + title)
      button.onpointermove = (e) => {
        if (e.pointerType === 'touch') return
        const tip = $('tip')
        tip.hidden = false
        tip.textContent = id + '  /  ' + derive(params).material + '\n' + title
        tip.style.left = Math.min(innerWidth - tip.offsetWidth - 5, e.clientX + 16) + 'px'
        tip.style.top = Math.min(innerHeight - tip.offsetHeight - 5, e.clientY + 16) + 'px'
      }
      button.onpointerleave = () => ($('tip').hidden = true)
      button.onclick = () => inspect(params, id)
      button.append(canvas)
      panel.append(button)
      queue.push({ params, canvas })
    }
    grid.append(panel)
  }
  $('count').textContent = queue.length + ' samples'
  const width = queue[0].canvas.parentElement.clientWidth
  const scale = common
    ? Math.max(...queue.map(({ params }) => params.size)) * 0.00165 * Math.max(1, height / width)
    : 0
  let i = 0
  function batch() {
    if (token !== revision) return
    const t = performance.now()
    try {
      do {
        const { canvas, params } = queue[i++]
        const d = Math.min(2, 340 / Math.max(width, height))
        canvas.width = width * d
        canvas.height = height * d
        thumbnail(canvas, seed, params, scale, queue.length > 100 ? 3 : 4)
      } while (i < queue.length && performance.now() - t < 25)
    } catch (err) {
      $('status').textContent = 'WebGL 2 rendering failed. ' + err.message
      return
    }
    $('status').textContent =
      i === queue.length
        ? survey
          ? 'Rows per panel · ' + [0, 1, 2, 3].map((j) => format(axes[1], sample(axes[1], j / 3))).join(' / ')
          : 'Click a sample to inspect its formation and wear.'
        : 'Rendering ' + i + ' of ' + queue.length + '…'
    if (i < queue.length) requestAnimationFrame(batch)
  }
  requestAnimationFrame(batch)
}
let ui,
  model,
  selected,
  pile = false,
  fresh = false
options($('secondary'), names(fields.material.items), 'Local')
function inspect(p, id, settings = {}) {
  $('tip').hidden = true
  selected = { ...p }
  pile = !!settings.deposit
  fresh = false
  $('sorting').value = settings.sorting ?? 50
  const river = !settings.deposit && p.world === 'Earth river' && p.material === 'Local' && p.size >= 2
  $('fill').value = settings.fill ?? (settings.deposit ? 0 : 65)
  $('secondary').value = settings.secondary ?? (river ? 'Basalt' : 'Local')
  $('fraction').value = settings.fraction ?? (river ? 35 : 0)
  $('sample').textContent = (id || 'Base') + '  /  Seed ' + state.seed
  $('modal').showModal()
  $('modal').scrollTop = 0
  $('modal').querySelector('section').scrollTop = 0
  ui ??= viewer($('stage'), $('bar'))
  update()
}
function update(keep = false) {
  const p = { ...selected, exposure: fresh ? 0 : selected.exposure }
  const seed = state.seed,
    sorting = +$('sorting').value
  model = pile
    ? deposit(seed, p, sorting, +$('fill').value, $('secondary').value, +$('fraction').value)
    : specimen(seed, p)
  const focus = pile ? model.children[0] : model
  const g = focus.geometry,
    stats = measure(g),
    e = derive(p)
  const dims = g.boundingBox.getSize(new Vector3()).toArray()
  $('name').textContent = e.material + ' · ' + grade(p.size).toLowerCase()
  $('source').textContent = p.world + '  /  ' + e.origin
  $('single').ariaPressed = String(!pile)
  $('pile').ariaPressed = String(pile)
  $('fresh').ariaPressed = String(fresh)
  $('fresh').textContent = fresh ? 'Return to sample' : 'Fresh break'
  $('age').value = p.exposure
  $('ageOut').textContent = p.exposure + '%'
  $('sortBox').hidden = !pile
  $('depositControls').hidden = !pile
  $('fillOut').textContent = $('fill').value + '%'
  $('fractionOut').textContent = $('fraction').value + '%'
  $('pile').textContent = pile ? 'Deposit · ' + model.children.length : 'Deposit'
  $('sortOut').textContent = sorting + '%'
  const mass = stats.volume * e.r.density
  const massText =
    mass >= 1
      ? +mass.toPrecision(3) + ' kg'
      : mass >= 0.001
        ? +(mass * 1000).toPrecision(3) + ' g'
        : mass >= 1e-6
          ? +(mass * 1e6).toPrecision(3) + ' mg'
          : +(mass * 1e9).toPrecision(3) + ' µg'
  $('stats').innerHTML = [
    [format('size', p.size), 'Long axis'],
    [stats.sphericity.toFixed(2), 'Sphericity'],
    [massText, 'Est. mass'],
  ]
    .map(([v, k]) => '<div><b>' + v + '</b>' + k + '</div>')
    .join('')
  $('process').innerHTML = [
    ['Rolling', e.roll],
    ['Wind cutting', e.cut],
    ['Cyclic stress', e.cracks],
    ['Surface loss', e.dissolve],
    ['Impact scars', e.scars],
  ]
    .map(
      ([k, v]) =>
        '<div class="values"><span>' +
        k +
        '</span><meter value="' +
        v +
        '"></meter><span>' +
        pct(v) +
        '</span></div>',
    )
    .join('')
  $('description').innerHTML =
    '<p><b>Formation. </b>' +
    origins[e.origin] +
    '</p><p><b>Reference site. </b>' +
    e.w.note +
    '</p>' +
    (p.material !== 'Local' && p.material !== e.w.native
      ? '<p>Material override · the reference site uses ' + e.w.native + '.</p>'
      : '') +
    (pile ? '<p>Measurements refer to the center sample.</p>' : '')
  $('data').innerHTML =
    row('XYZ', dims.map((d) => format('size', 1000 * d)).join(' × ')) +
    row('Volume', stats.volume.toPrecision(4) + ' m³') +
    row('Surface', stats.area.toPrecision(4) + ' m²') +
    row('Density', e.r.density + ' kg/m³') +
    row('Triangles', stats.triangles) +
    keys.map((k) => row(fields[k].label, format(k, p[k]))).join('')
  ui.show(model, keep)
}
$('age').oninput = () => {
  selected.exposure = +$('age').value
  fresh = false
  update(true)
}
for (const k of ['sorting', 'fill', 'fraction', 'secondary']) $(k).oninput = () => update()
$('single').onclick = () => {
  pile = false
  update()
}
$('pile').onclick = () => {
  pile = true
  update()
}
$('fresh').onclick = () => {
  fresh = !fresh
  update(true)
}
$('reset').onclick = () => ui.fit()
$('inspect').onclick = () => inspect(state.base)
$('guide').onclick = () => $('notes').showModal()
$('promote').onclick = () => {
  state.base = { ...model.userData.params }
  $('study').value = 'Custom'
  $('modal').close()
  setup()
}
for (const el of document.querySelectorAll('.close')) el.onclick = () => el.closest('dialog').close()
$('modal').onclose = () => {
  ui.clear()
  model = null
}
function download(blob, tag) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = 'lithos-' + state.seed + '-' + tag
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
function save(data, tag) {
  download(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), tag)
}
$('save').onclick = () => save(recipe(state), 'atlas.json')
$('json').onclick = () => save(model.userData, 'sample.json')
$('glb').onclick = async () => {
  const el = $('glb')
  el.disabled = true
  try {
    const data = await new GLTFExporter().parseAsync(model, { binary: true })
    download(new Blob([data], { type: 'model/gltf-binary' }), 'sample.glb')
  } finally {
    el.disabled = false
  }
}
$('open').onclick = () => $('file').click()
$('file').onchange = async (e) => {
  if (!e.target.files.length) return
  try {
    const data = JSON.parse(await e.target.files[0].text())
    state = restore(data)
    $('study').value = 'Custom'
    setup()
    if (data.params) inspect(state.base, 'Loaded', data)
  } catch (err) {
    alert('Cannot open file. ' + err.message)
  }
  e.target.value = ''
}
choose('World survey')

const showTextures = materials(zipSync)
$('textures').onclick = () =>
  showTextures(bedSurfaces(state.base), state.seed, () => ({
    object: specimen(state.seed, state.base),
    owned: true,
  }))
$('sampleTextures').onclick = () =>
  showTextures(bedSurfaces(model.userData.params, pile ? model : null), state.seed, () => ({ object: model }))
if (location.hash === '#cobbles') {
  $('study').value = 'River cobbles'
  choose('River cobbles')
  inspect(state.base)
  $('pile').click()
  $('sampleTextures').click()
}
if (location.hash === '#textures') $('textures').click()
