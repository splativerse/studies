import { layerInfo, heightKm, lidMax, soundingStep, pressureText, species, decks } from './decks.js'
import { coldFront, front, growthMinutes } from './front.js'
import { pressureFed } from './source.js'
import { precipitationPanel, fallout } from './fallout.js'
import { reference, fieldFor } from './cell.js'
import { bulk } from './bulk.js'
import { zipSync } from 'three/addons/libs/fflate.module.js'
import { systems, spanKm, layers, controls, validate, generate, sounding, terrain } from './system.js'
import { paintMap } from './maps.js'
import { clamp } from './volume.js'
import { heating } from './parcel.js'
import { split } from './packet.js'

export function groupZip(scene, view) {
  const utf = (s) => new TextEncoder().encode(s)
  const json = (v) => utf(JSON.stringify(v, null, 2))
  const { parts, recipe: r, cells, evolution } = scene
  const v = view.site != null || r.type === 0 ? reference(scene, view.site ?? 0) : null
  const detail = {}
  if (v) {
    const field = fieldFor(v, view)
    detail['precipitation.json'] = json(fallout(v).event)
    detail['extinction.f32'] = new Uint8Array(v.sigma.buffer)
    detail['cell.json'] = json({
      site: v.site,
      form: v.form,
      n: v.n,
      origin: v.origin,
      step: v.step,
      heading: v.heading,
      anvil: v.anvil,
      source: v.state.source,
      foot: v.foot ?? null,
      layout:
        'Reference extinction in inverse metres, x + n*(y + n*z), centers at origin + step*(index+.5), metres Y up.',
      profile: view.profile ?? 'reference',
      hardness: view.hardness,
      subdivision: field.subdivision,
      bodies: field.fitted ?? v.bodies,
      bands: field.bands,
      gain: field.gain,
      fit: 'Body coordinates and radii in metres. Add signed weighted kernels, clamp extinction at zero, then apply gain (default 1). See BODIES.md.',
    })
    if (field !== v) detail['approximation.f32'] = new Uint8Array(field.sigma.buffer)
  }
  const rows = new Float32Array(parts.length * 10)
  parts.forEach(({ x, y, z, a, b, c, mass }, i) =>
    rows.set([x * 1000, y * 1000, z * 1000, a * a * 1e6, 0, 0, b * b * 1e6, 0, c * c * 1e6, mass], i * 10),
  )
  const profile = sounding(r, view.x, view.z)
  return zipSync(
    {
      'recipe.json': json(r),
      ...detail,
      ...(rows.length ? { 'gaussians.f32': new Uint8Array(rows.buffer) } : {}),
      'cells.json': json(cells),
      'exchange.json': json(evolution),
      'sounding.json': json(profile),
      'manifest.json': json({
        split: split(r.seed),
        atmosphere: bulk(r.params, r.layers),
        spanKm: scene.span,
        verticalKm: heightKm(r.params),
        layer: layerInfo(r.params),
        view,
        count: parts.length,
        format:
          'Float32 LE x,y,z metres, Cxx,Cxy,Cxz,Cyy,Cyz,Czz m², integrated extinction m². Y up, X east, Z south.',
        units:
          'View, cells and sites use km and hPa. first and count index contiguous Gaussian rows. Vapor and liquid in kg/kg dry air. Temperature offsets in K. Sounding density kg/m³, vertical gradient hPa/km.',
      }),
    },
    { level: 4, mtime: new Date(2000, 0, 1) },
  )
}
const $ = (id) => document.getElementById(id)
const num = (x, d = 1) => x.toFixed(d)
function show(id, rows) {
  $(id).replaceChildren()
  for (const [key, value] of rows) {
    const row = document.createElement('div')
    row.className = 'values'
    for (const text of [key, value]) {
      const s = document.createElement('span')
      s.textContent = text
      row.append(s)
    }
    $(id).append(row)
  }
}
export function groups(get, save, redraw, prepareFront) {
  let type = 3,
    settings = { ...layers },
    scene,
    selected = 0,
    pending
  const v = {
    x: 0,
    z: 0,
    cx: 0,
    cz: 0,
    span: 600,
    level: 2,
    plane: false,
    tilt: 0,
    nodes: false,
    floor: true,
    contours: true,
  }
  let columnParams = {}
  let timer
  function stop() {
    clearTimeout(timer)
    timer = null
    $('playTime').textContent = 'Play'
    $('playTime').setAttribute('aria-pressed', 'false')
  }
  $('playTime').onclick = () => {
    if (timer != null) return stop()
    const clock = $('minutes')
    $('playTime').textContent = 'Pause'
    $('playTime').setAttribute('aria-pressed', 'true')
    const advance = () => {
      clock.value = +clock.value >= 60 ? 0 : +clock.value + +clock.step
      redraw()
      if (+clock.value >= 60) return stop()
      timer = setTimeout(advance, 680)
    }
    advance()
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop()
  })
  const recipe = () => ({
    tool: 'Atmos systems',
    version: 1,
    type,
    layers: { ...settings },
    params: { ...get().base },
    seed: get().seed,
    minutes: +$('minutes').value,
    coupled: $('coupled').checked,
    growth: $('growth').checked,
    ...(type === coldFront ? { contrast: +$('contrast').value } : {}),
  })
  function init() {
    stop()
    $('systemType').value = type
    $('contrastBox').hidden = type !== coldFront
    $('contrastOut').value = $('contrast').value + ' K'
    $('systemFields').replaceChildren()
    for (const [heading, fieldList] of [
      ['Wind & terrain', ['wind', 'relief']],
      ['Layers & pressure', ['mixed', 'aloft', 'trop', 'gradient', 'low']],
    ]) {
      const group = document.createElement('details')
      group.open = true
      const title = document.createElement('summary')
      title.textContent = heading
      group.append(title)
      for (const k of fieldList) {
        const [name, unit, min, limit, step] = controls[k]
        const max = k === 'trop' ? lidMax(columnParams) : limit
        const label = document.createElement('label'),
          output = document.createElement('output'),
          input = document.createElement('input')
        Object.assign(input, { type: 'range', min, max, step, value: settings[k] })
        input.oninput = () => {
          settings[k] = +input.value
          output.value = input.value + ' ' + unit
        }
        input.oninput()
        input.onchange = redraw
        label.id = 'layer-' + k
        label.append(name, output, input)
        group.append(label)
      }
      $('systemFields').append(group)
    }
  }
  function fit() {
    v.site = type === 0 ? 0 : null
    v.profile = 'reference'
    $('bodyProfile').value = 'reference'
    $('subdivision').hidden = true
    $('quality').hidden = true
    $('hardLabel').hidden = true
    Object.assign(v, { x: 0, z: 0, cx: 0, cz: 0, span: spanKm(type, columnParams) })
  }
  systems.forEach(([name, km], i) => $('systemType').add(new Option(name + ' · ' + km + ' km', i)))
  $('systemType').onchange = (e) => {
    type = +e.target.value
    settings.low = systems[type][3]
    $('growth').checked = type === coldFront
    fit()
    init()
    if (type === coldFront && prepareFront()) return
    redraw()
  }
  v.subdivision = 0.5
  $('subdivision').onchange = (e) => {
    v.subdivision = +e.target.value
    paint()
  }
  v.quality = 0
  $('quality').onchange = (e) => {
    v.quality = +e.target.value
    paint()
  }
  v.profile = 'reference'
  v.hardness = 2
  v.lamp = 0.55
  $('internal').onchange = (e) => {
    v.internal = e.target.checked
    $('lampLabel').hidden = !v.internal
    paint()
  }
  $('lamp').onchange = (e) => {
    v.lamp = e.target.value / 100
    paint()
  }
  $('bodyProfile').onchange = (e) => {
    v.profile = e.target.value
    $('subdivision').hidden = v.profile !== 'bezier'
    $('quality').hidden = v.profile === 'reference'
    $('hardLabel').hidden = v.profile !== 'compact'
    paint()
  }
  $('hardness').oninput = (e) => ($('hardOut').value = e.target.value)
  $('hardness').onchange = (e) => {
    v.hardness = +e.target.value
    paint()
  }
  $('fitSystem').onclick = () => {
    fit()
    paint()
  }
  $('minutes').oninput = () => ($('when').value = $('minutes').value + ' min')
  $('contrast').oninput = () => ($('contrastOut').value = $('contrast').value + ' K')
  $('minutes').onchange = () => {
    stop()
    redraw()
  }
  $('coupled').onchange = $('contrast').onchange = $('growth').onchange = redraw
  $('floor').onchange = () => {
    v.floor = $('floor').checked
    paint()
  }
  $('alt').oninput = () => {
    v.level = +$('alt').value
    paint()
  }
  function setTilt() {
    v.tilt = +$('tilt').value
    $('tiltOut').value = v.tilt + '°'
    $('isobars').disabled = $('nodes').disabled = v.tilt > 0 && !v.plane
    $('tilt').disabled = v.plane
    $('mapHint').textContent =
      v.tilt && !v.plane
        ? 'Oblique view · Click to sample at mid-height · Return to 0° for isobars'
        : 'Click to move the section · Scroll to zoom · Arrow shows wind direction'
    paint()
  }
  $('tilt').oninput = setTilt
  $('nodes').onchange = (e) => {
    v.nodes = e.target.checked
    paint()
  }
  $('isobars').onchange = (e) => {
    v.contours = e.target.checked
    paint()
  }
  for (const id of ['over', 'levelView'])
    $(id).onclick = () => {
      v.plane = id === 'levelView'
      setTilt()
      $('over').setAttribute('aria-pressed', !v.plane)
      $('levelView').setAttribute('aria-pressed', v.plane)
      paint()
    }
  function zoom(f) {
    v.span = clamp(v.span * f, 8, scene.span)
    const lim = (scene.span - v.span) / 2
    v.cx = clamp(v.x, -lim, lim)
    v.cz = clamp(v.z, -lim, lim)
    paint()
  }
  $('zoomIn').onclick = () => zoom(0.5)
  $('zoomOut').onclick = () => zoom(2)
  function jump(i, close) {
    if (!scene.cells.length) return
    selected = (i + scene.cells.length) % scene.cells.length
    const a = scene.cells[selected]
    v.x = a.x
    v.z = a.z
    if (close || v.site != null) v.site = a.site
    zoom(close ? Math.max(14, a.top * 1.68) / v.span : 1)
  }
  $('previous').onclick = () => jump(selected - 1, false)
  $('next').onclick = () => jump(selected + 1, false)
  $('zoomCell').onclick = () => jump(selected, true)
  function point(e) {
    const b = $('plan').getBoundingClientRect()
    v.x = v.cx + v.span * ((e.clientX - b.left) / b.width - 0.5)
    v.z = clamp(
      v.cz +
        (v.span * ((e.clientY - b.top) / b.height - 0.5)) /
          (v.plane ? 1 : Math.cos((v.tilt * Math.PI) / 180)),
      -scene.span / 2,
      scene.span / 2,
    )
  }
  $('plan').onclick = (e) => {
    point(e)
    paint()
  }
  $('plan').onwheel = (e) => {
    e.preventDefault()
    point(e)
    zoom(e.deltaY > 0 ? 1.5 : 1 / 1.5)
  }
  $('section').onclick = (e) => {
    const b = $('section').getBoundingClientRect()
    v.x = v.cx + v.span * ((e.clientX - b.left) / b.width - 0.5)
    $('alt').value = heightKm(scene.recipe.params) * (1 - (e.clientY - b.top) / b.height)
    $('alt').oninput()
  }
  $('exportSystem').onclick = () => save('atmos-group-' + scene.recipe.seed + '.zip', groupZip(scene, v))
  function nearest(list) {
    let best = Infinity,
      index = 0
    list.forEach(({ x, z }, i) => {
      const d = (v.x - x) ** 2 + (v.z - z) ** 2
      if (d < best) {
        best = d
        index = i
      }
    })
    return index
  }
  function paint() {
    if (!scene) return
    cancelAnimationFrame(pending)
    pending = requestAnimationFrame(() => {
      const r = scene.recipe
      if (type === 0) v.site = 0
      if (v.site != null && v.site >= scene.evolution.sites.length) v.site = null
      const index = v.site ?? nearest(scene.evolution.sites)
      selected =
        v.site == null
          ? nearest(scene.cells)
          : Math.max(
              0,
              scene.cells.findIndex((c) => c.site === v.site),
            )
      $('floor').disabled = v.plane || (v.site != null && v.internal)
      $('cellRain').hidden = v.site == null
      $('bodyTools').hidden = v.site == null
      $('fitSystem').textContent = v.site != null && type !== 0 ? 'Full system' : 'Fit system'
      if (v.site != null) {
        const volume = reference(scene, v.site)
        if (type === 0 && v.span === scene.span) {
          v.cx = v.cz = 0
        }
        if (type === 0 && volume.anvil && v.span === scene.span) {
          const [ux, uz] = volume.heading
          const shift = volume.anvil.direction * volume.anvil.length * 0.00025
          v.cx = (volume.origin[0] + volume.extent[0] / 2) / 1000 + ux * shift
          v.cz = (volume.origin[2] + volume.extent[2] / 2) / 1000 + uz * shift
        }
        precipitationPanel($('cellRain'), volume, save)
        const displayed = fieldFor(volume, v)
        $('fitNote').textContent =
          displayed === volume ? '160³ reference' : displayed.fitted.length + ' weighted bodies'
        if (volume.foot)
          $('fitNote').textContent +=
            ' · Base ' +
            num(volume.foot.baseM / 1000, 2) +
            ' km · ' +
            (r.params.deck ? pressureText(volume.foot.baseHpa) : num(volume.foot.baseHpa, 0) + ' hPa')
        if (volume.anvil)
          $('fitNote').textContent +=
            ' · Anvil ' +
            (volume.anvil.length / 1000).toFixed(1) +
            ' km spread' +
            (v.profile === 'bezier'
              ? ' · ' + displayed.fitted.filter((b) => b.bow && b.weight > 0).length + ' curved ribs'
              : '')
      }
      const site = scene.evolution.sites[index]
      const h = Math.round(v.level / soundingStep(r.params))
      const probe = (x, z) => sounding(r, x, z)[h]
      const a = probe(v.x, v.z),
        dx = probe(v.x + 0.5, v.z).hPa - probe(v.x - 0.5, v.z).hPa,
        dz = probe(v.x, v.z + 0.5).hPa - probe(v.x, v.z - 0.5).hPa
      const ground = terrain(r, v.x, v.z),
        power = heating(r.params)
      $('footprint').textContent = num(v.span, v.span < 50 ? 1 : 0) + ' km'
      $('altText').value = num(v.level) + ' km'
      $('site').textContent = 'Site ' + (index + 1) + ' / ' + scene.evolution.sites.length
      $('systemCount').textContent =
        v.site != null
          ? 'Cell volume · ' + (index + 1)
          : scene.cells.length.toLocaleString() +
            ' cloudy · ' +
            scene.parts.length.toLocaleString() +
            ' overview splats'
      for (const id of ['previous', 'next', 'zoomCell']) $(id).disabled = !scene.cells.length
      const below = v.level < ground.ground
      const range =
        r.params.deck && site.depth
          ? pressureText(site.baseHpa) + ' → ' + pressureText(site.cloudTopHpa)
          : 'Clear'
      $('deckSummary').hidden = !r.params.deck
      if (r.params.deck)
        $('deckSummary').textContent = site.depth
          ? 'Nearest cloud · ' + num(site.base, 1) + '–' + num(site.cloudTop, 1) + ' km · ' + range
          : 'Nearest site · Clear'
      show('weather', [
        [
          'Pressure at cursor',
          below ? 'Below ground' : r.params.deck ? pressureText(a.hPa) : num(a.hPa) + ' hPa',
        ],
        ...(r.params.deck
          ? [
              [
                'Pressure window',
                a.hPa >= decks[r.params.deck].band[0] * 1000 && a.hPa <= decks[r.params.deck].band[1] * 1000
                  ? 'Inside'
                  : 'Outside',
              ],
            ]
          : []),
        ['Vertical gradient', below ? '—' : num(a.vertical, 2) + ' hPa/km'],
        ['Horizontal gradient', below ? '—' : num(Math.hypot(dx, dz) * 100, 2) + ' hPa/100 km'],
        ['Air temperature · density', below ? '—' : num(a.kelvin) + ' K · ' + num(a.rho, 2) + ' kg/m³'],
        pressureFed(r.params)
          ? ['Launch level', num(ground.pressure) + ' hPa']
          : ['Surface · terrain lift', num(ground.ground, 2) + ' · ' + num(ground.orographic, 2) + ' km'],
        ['Stellar + other heat', num(power.stellar) + ' + ' + r.params.heat + ' W/m²'],
      ])
      show('exchange', [
        ...(type === coldFront
          ? [
              ['Front speed', num(front(r, site.z).speed) + ' m/s east'],
              ['Lift from front', num(site.frontLiftKm, 2) + ' km'],
            ]
          : []),
        ...(r.growth
          ? [
              [
                'Stage · first cloud',
                site.stage + (site.onsetMin == null ? '' : ' · ' + site.onsetMin + ' min'),
              ],
              [
                'Ascent · potential depth',
                num(site.ascentM / 1000, 2) + ' · ' + num(site.potentialKm, 2) + ' km',
              ],
            ]
          : []),
        ['Effective lift width', num(site.form.widthKm, 2) + ' km'],
        ['Source mass', num(site.source.massKgM2) + ' kg/m²'],
        [
          'Source Δp · gradient',
          num(site.source.spanHpa) + ' hPa · ' + num(site.source.gradientHpaKm) + ' hPa/km',
        ],
        ['Local lift', num(site.lift, 2) + ' km'],
        [
          'Cloud base → top',
          site.depth ? num(site.ground + site.base) + ' → ' + num(site.cloudTop) + ' km' : 'Clear',
        ],
        ...(r.params.deck
          ? [
              ['Cloud pressure', range],
              ['Ascent limit', site.stop],
            ]
          : []),
        ['Upper warming', num(site.upper, 3) + ' K'],
        ['Lower cooling', num(-site.lower, 3) + ' K'],
        [
          'Condensed · evaporated',
          num(1000 * site.condensed, 2) + ' · ' + num(1000 * site.evaporated, 2) + ' g/kg',
        ],
        ['Neighbor links in group', scene.evolution.edges.toLocaleString()],
      ])
      $('systemNotice').textContent =
        (pressureFed(r.params)
          ? 'Height above the launch pressure. Fallout can continue below this layer. '
          : '') +
        (type === coldFront
          ? 'Contrast drives the eastward front. Lift acts on the warm air. '
          : 'Prescribed layout · ') +
        species(r.params) +
        ' only. Background pressure uses hydrostatic balance. Cuts show extinction on a vertically exaggerated section.'
      paintMap($('plan'), scene, v)
      paintMap($('section'), scene, v, true)
    })
  }
  init()
  return {
    stop,
    render() {
      const p = get().base
      const change = p.deck !== columnParams.deck || heightKm(p) !== heightKm(columnParams)
      if (change) {
        settings.trop = p.deck ? 0.875 * heightKm(p) : layers.trop
        columnParams = { ...p }
        init()
        fit()
      }
      columnParams = { ...p }
      $('alt').max = heightKm(p)
      $('alt').step = soundingStep(p)
      if (change) v.level = p.deck ? heightKm(p) / 4 : 2
      $('alt').value = v.level
      v.level = +$('alt').value
      const step = $('growth').checked ? growthMinutes : 10
      $('minutes').step = step
      $('minutes').value = Math.round(+$('minutes').value / step) * step
      $('minutes').oninput()
      const r = recipe()
      const detached = pressureFed(r.params)
      $('floorText').textContent = detached ? 'Lower cloud deck' : 'Ground shadows'
      $('layer-relief').hidden = detached
      $('systemFields').querySelector('summary').textContent = detached ? 'Wind' : 'Wind & terrain'
      $('layer-trop').firstChild.textContent = detached ? 'Stable lid' : 'Tropopause'
      const full = v.span === scene?.span
      scene = generate(r)
      $('systemType').options[0].textContent = systems[0][0] + ' · ' + spanKm(0, p) + ' km'
      if (type === 0 && (full || v.span > scene.span || change)) v.span = scene.span
      const growing = scene.evolution.sites.filter((a) => a.stage === 'Growing').length
      $('stages').textContent =
        scene.cells.length + ' cloudy' + (r.growth ? ' · ' + growing + ' growing' : '')
      paint()
    },
    recipe,
    restore(r) {
      validate(r)
      type = r.type
      columnParams = { ...r.params }
      settings = { ...r.layers }
      $('minutes').step = r.growth ? growthMinutes : 10
      $('minutes').value = r.minutes
      $('coupled').checked = r.coupled
      $('growth').checked = !!r.growth
      $('contrast').value = r.contrast ?? 8
      fit()
      init()
    },
  }
}
