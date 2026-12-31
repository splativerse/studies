import { landmarks } from './landmarks.js'
import { showMap } from './map-view.js'
import { landformDefaults, landformControls, landformLimit } from './landforms.js'
import example from '../examples/landforms.json' with { type: 'json' }
import { families } from './surface.js'
import { paint } from './relief.js'
import { preset } from './model.js'
import { tileSource, overview } from './tiles.js'
import { locate, project, pages } from './cube.js'
import { sites as originalSites, plateSites, cols, rows, windowFor, review, impactSection } from './review.js'

import { layerNames, reading, legend, tint, isChannel } from './layers.js'

export function mountReview(scope, changed, patchFor) {
  const $ = (id) => scope.getElementById(id)
  for (const [key, name] of Object.entries(layerNames)) $('channel').add(new Option(name, key))
  $('channel').onchange = () => {
    layer = 'fine'
    display()
  }
  const ctx = (id) => $(id).getContext('2d')
  const names = ['+X', '−X', '+Y', '−Y', '+Z', '−Z']
  const format = (m) =>
    m >= 10000
      ? (m / 1000).toFixed(0) + ' km'
      : m >= 1000
        ? (m / 1000).toFixed(2) + ' km'
        : m >= 10
          ? m.toFixed(1) + ' m'
          : m.toFixed(3) + ' m'
  const fixed = (h) => h.toLocaleString('en-US', { maximumFractionDigits: Math.abs(h) < 100 ? 2 : 0 }) + ' m'
  const clamp = (t, m = 1) => Math.max(0, Math.min(t, m))
  let params, source, view, surface, atlas, inspect, activePatch, overviewId
  let sites = originalSites,
    site = sites.coast,
    level = site.level,
    layer = 'fine',
    pointer
  function terrainTint(low, high) {
    if (sites !== plateSites) return null
    const dry = params.right === 'dry' || params.medium === 'none' || !params.coverage
    const methane = params.medium === 'methane',
      ice = params.right === 'ice'
    if (!dry && !methane && !ice) return null
    return (u, v, h) => {
      const t = clamp((h - low) / (high - low || 1))
      if (ice)
        return h <= 0
          ? [114 + 73 * t, 156 + 59 * t, 178 + 53 * t]
          : [186 + 53 * t, 198 + 48 * t, 207 + 42 * t]
      if (methane && h <= 0) return [29 + 16 * t, 24 + 14 * t, 28 + 11 * t]
      if (methane || params.medium !== 'none') return [148 + 83 * t, 93 + 78 * t, 62 + 61 * t]
      const value = 105 + 86 * t
      if (params.shellPct) return [128 + 94 * t, 143 + 88 * t, 152 + 79 * t]
      if (params.resurfacePct) return [value * 1.12, value * 1.045, value * 0.86]
      return [value * 1.04, value, value * 0.96]
    }
  }
  function overviewImage(base) {
    const id = [base.terrainId, params.medium, params.right].join('/')
    if (overviewId === id) return
    overviewId = id
    const heights = overview(base),
      data = new Float32Array(721 * 361)
    let low = Infinity,
      high = -Infinity
    for (let y = 0; y <= 360; y++)
      for (let x = 0; x <= 720; x++) {
        const height = heights[Math.max(0, 359 - y) * 720 + (x % 720)]
        low = Math.min(low, height)
        high = Math.max(high, height)
        data[721 * y + x] = height
      }
    paint(ctx('map'), { w: 720, h: 360, data }, low, high, false, terrainTint(low, high))
    atlas = ctx('map').getImageData(0, 0, 720, 360)
  }
  function world(up) {
    return [360 + (Math.atan2(up[0], up[2]) * 360) / Math.PI, 180 - (Math.asin(up[1]) * 360) / Math.PI]
  }
  function locator() {
    const c = ctx('map')
    c.putImageData(atlas, 0, 0)
    const [mx, my] = world(view.position(...pointer))
    const corners = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
      [0, 0],
    ]
    c.beginPath()
    let last
    for (let j = 0; j < 4; j++)
      for (let i = 0; i <= 32; i++) {
        const [x, y] = world(
          view.position(...corners[j].map((a, k) => a + ((corners[j + 1][k] - a) * i) / 32)),
        )
        if (last === undefined || Math.abs(last - x) > 360) c.moveTo(x, y)
        else c.lineTo(x, y)
        last = x
      }
    c.lineWidth = 3
    c.strokeStyle = '#ffdb7c'
    c.stroke()
    if (level < 11) {
      c.beginPath()
      c.arc(mx, my, 8, 0, Math.PI * 2)
      c.lineWidth = 6
      c.strokeStyle = '#0b1822'
      c.stroke()
      c.lineWidth = 3
      c.strokeStyle = '#ffda87'
      c.stroke()
    }
    const label = (n, a, b) => Math.abs(n).toFixed(level < 4 ? 4 : 2) + '°' + (n < 0 ? a : b)
    $('coords').textContent = label(90 - my / 2, 'S', 'N') + ' · ' + label(mx / 2 - 180, 'W', 'E')
    const up = view.position(...pointer)
    const { face, x, z } = locate(up)
    const lod = level + Number(layer === 'parent')
    const address = (v) => Math.min(pages / 2 ** lod - 1, Math.floor(v / 2 ** lod))
    $('where').textContent =
      'Tile ' +
      [face, address(x), address(z), lod].join(',') +
      ' · ' +
      (inspect?.(up) ?? 'Select a point on the map.')
  }
  $('history').onchange = () => profile(...pointer)
  function profile(u, v) {
    const { fine, parent } = surface
    const c = ctx('profile')
    c.fillStyle = '#101f29'
    c.fillRect(0, 0, 720, 224)
    const j = Math.round(v * fine.h)
    function row(g) {
      const z = (j * g.h) / fine.h,
        y = Math.floor(z)
      return Array.from({ length: g.w + 1 }, (_, i) => {
        const k = y * (g.w + 1) + i
        return z === y ? g.data[k] : (g.data[k] + g.data[k + g.w + 1]) / 2
      })
    }
    const history = $('history').checked && !$('impactSites').hidden
    $('profiles').hidden = history
    $('stages').hidden = !history
    const chart = $('profile')
    chart.setAttribute(
      'aria-label',
      history
        ? 'Elevation before impact, after the strike and after shared wear'
        : 'Parent and child elevations',
    )
    const lines = history
      ? impactSection(source.geologyAt, view, j / fine.h, fine.w)
      : [row(parent), row(fine)]
    const [a, b] = lines
    const low = Math.min(...lines.flat()),
      high = Math.max(...lines.flat())
    const y = (h) => (high === low ? 112 : 180 - ((h - low) / (high - low)) * 136)
    c.font = '22px system-ui'
    c.fillStyle = '#b2c4ca'
    c.fillText(fixed(high), 12, 28)
    if (low !== high) c.fillText(fixed(low), 12, 213)
    if (low <= 0 && high > 0) {
      c.fillStyle = '#254d6b66'
      c.fillRect(0, y(0), 720, 224 - y(0))
      c.fillStyle = '#689ed4'
      c.fillRect(0, y(0), 720, 2)
    }
    for (const line of [...lines].reverse()) {
      c.beginPath()
      line.forEach((h, i) => c.lineTo((720 * i) / (line.length - 1), y(h)))
      c.strokeStyle = line === a ? '#ffda87' : line === b ? '#80dfcd' : '#85aefc'
      c.setLineDash(line === a ? [8, 8] : [])
      c.lineWidth = line === a ? 2.5 : 4
      c.stroke()
    }
    c.setLineDash([])
    const height = b[Math.round(u * fine.w)]
    c.beginPath()
    c.arc(u * 720, y(height), 7, 0, 2 * Math.PI)
    c.fillStyle = '#ffda87'
    c.fill()
    $('elevation').textContent = fixed(height)
  }
  function marks() {
    const c = ctx('mark'),
      w = 1024,
      h = 768
    c.clearRect(0, 0, w, h)
    c.save()
    if ($('grid').checked) {
      const step = layer === 'parent' ? 256 : 128
      c.beginPath()
      for (let i = step; i < w; i += step) {
        c.moveTo(i, 0)
        c.lineTo(i, h)
      }
      for (let i = step; i < h; i += step) {
        c.moveTo(0, i)
        c.lineTo(w, i)
      }
      c.strokeStyle = '#09162066'
      c.lineWidth = 2
      c.stroke()
      c.strokeStyle = '#fffee885'
      c.lineWidth = 1
      c.stroke()
      if (site.fold) {
        c.strokeStyle = '#ffdc8f'
        c.lineWidth = 2
        c.beginPath()
        c.moveTo(512, 0)
        c.lineTo(512, h)
        c.stroke()
      }
    }
    const [u, v] = pointer
    c.beginPath()
    c.moveTo(0, v * h)
    c.lineTo(w, v * h)
    c.strokeStyle = '#09212bd9'
    c.lineWidth = 2
    c.stroke()
    c.setLineDash([9, 5])
    c.strokeStyle = '#ffdb88'
    c.lineWidth = 1.5
    c.stroke()
    c.setLineDash([])
    c.beginPath()
    c.arc(u * w, v * h, 8, 0, 2 * Math.PI)
    c.lineWidth = 5
    c.strokeStyle = '#142735'
    c.stroke()
    c.strokeStyle = '#ffda87'
    c.lineWidth = 3
    c.stroke()
    c.font = '500 17px system-ui'
    const title =
      (layer === 'parent' ? '12 parents' : '48 children') +
      '   /   ' +
      (site.fold ? '+Y  ↔  +X' : names[site.face]) +
      '   /   L' +
      (level + (layer === 'parent' ? 1 : 0))
    for (const [s, x, y] of [
      [title, 18, 17],
      ['Width  ' + format(surface.widthM), 18, h - 54],
    ]) {
      c.fillStyle = '#071621d9'
      c.fillRect(x, y, c.measureText(s).width + 26, 36)
      c.fillStyle = '#ebf5f4'
      c.fillText(s, x + 13, y + 24)
    }
    c.restore()
    profile(u, v)
    locator()
  }
  // The global receiver graph stays at its native resolution. Only unfold
  // the two visible faces of the seam preset, just as in the height mosaic.
  function routes({ width, receiver }) {
    const { left, top, n } = view
    const c = ctx('relief')
    function point(i) {
      const face = Math.floor(i / (width * width))
      let x = (((i % width) + 0.5) * n) / width,
        z = (((Math.floor(i / width) % width) + 0.5) * n) / width
      if (face !== site.face) {
        if (!site.fold || face !== 0) return null
        ;[x, z] = [n + z, n - x]
      }
      return [((x - left) * c.canvas.width) / cols, ((z - top) * c.canvas.height) / rows]
    }
    c.beginPath()
    for (let i = 0; i < receiver.length; i++) {
      if (receiver[i] < 0) continue
      const a = point(i),
        b = point(receiver[i])
      if (!a || !b) continue
      const dx = b[0] - a[0],
        dy = b[1] - a[1],
        size = Math.hypot(dx, dy)
      const u = dx / size,
        v = dy / size,
        r = Math.min(size * 0.35, 12),
        x = b[0] - 0.25 * dx,
        y = b[1] - 0.25 * dy
      c.moveTo(...a)
      c.lineTo(...b)
      c.moveTo(x - r * u + 0.5 * r * v, y - r * v - 0.5 * r * u)
      c.lineTo(x, y)
      c.lineTo(x - r * u - 0.5 * r * v, y - r * v + 0.5 * r * u)
    }
    c.lineWidth = 5
    c.strokeStyle = '#061e36c9'
    c.stroke()
    c.lineWidth = 2.2
    c.strokeStyle = '#8cf4ff'
    c.stroke()
  }

  function riverLines(water) {
    const { left, top, n } = view
    const c = ctx('relief')
    function xy(up) {
      const p = project(up, site.face, n)
      if (!p) return null
      let { x, z } = p
      if (site.fold && x > n) {
        const q = project(up, 0, n)
        if (!q) return null
        x = n + q.z
        z = n - q.x
      }
      return [(x - left) * 128, (z - top) * 128]
    }
    c.save()
    c.lineCap = 'round'
    for (const r of water.channels) {
      const a = xy(r.a)
      if (!a || a[0] < -300 || a[0] > 1324 || a[1] < -300 || a[1] > 1068) continue
      const u = xy(r.u),
        v = xy(r.v),
        b = xy(r.b)
      if (!u || !v || !b) continue
      c.beginPath()
      c.moveTo(...a)
      c.bezierCurveTo(...u, ...v, ...b)
      const breadth = 1.2 + 0.55 * Math.log2(r.km2 / (water.cellKm2 * 4))
      c.lineWidth = breadth + 2
      c.strokeStyle = '#0a395685'
      c.stroke()
      c.lineWidth = breadth
      c.strokeStyle = '#74e4fa'
      c.stroke()
    }
    c.restore()
  }
  function basinColor(pool) {
    if (!pool) return null
    if (!pool.depthM) return [234, 196, 132, 1]
    const t = clamp(Math.sqrt(pool.depthM / 120))
    return [46 - 38 * t, 172 - 111 * t, 185 - 79 * t, 1]
  }
  const swatches = [
    [235, 99, 57],
    [88, 111, 138],
    [223, 178, 100],
    [214, 249, 255],
  ]
  function lithosColor(weights) {
    return [0, 1, 2].map((k) =>
      weights.reduce((total, value, i) => total + (swatches[i][k] * value) / 255, 0),
    )
  }
  const styles = ['single', 'oblique', 'pair', 'skip', 'splash']
  function focusImpact(style, event) {
    const candidates = source.impacts.filter((c) => !c.member && c.style === style)
    const score = (c) =>
      Math.min(c.depthM, 1600) * Math.sqrt(c.radiusM) * (Math.max(...c.up.map(Math.abs)) > 0.8 ? 1 : 0.3)
    candidates.sort((a, b) => score(b) - score(a))
    const root =
      candidates.find((c) => c.id === event) ??
      candidates.find(
        (c) =>
          c.buried < 0.5 &&
          source.ground(c.up) > 0 &&
          (style !== 'skip' || source.impacts.some((a) => a.event === c.id && a.member === 3)),
      ) ??
      candidates[0]
    if (!root) return false
    const family = source.impacts.filter((c) => c.event === root.id)
    const centre = root.up.map((_, i) => family.reduce((sum, c) => sum + c.up[i], 0))
    const up = centre.map((x) => x / Math.hypot(...centre))
    const radius = Math.max(
      ...family.map((c) => Math.hypot(...c.up.map((x, i) => x - up[i])) + c.rim * c.radius),
    )
    site = {
      ...locate(up),
      feature: style,
      event: root.id,
      info:
        'Impact ' +
        root.id +
        ' · ' +
        family.length +
        ' site' +
        (family.length === 1 ? '' : 's') +
        ' · Rim radius ' +
        format(root.rim * root.radiusM),
    }
    level = Math.max(0, Math.min(13, Math.round(Math.log2(radius * (style === 'pair' ? 23500 : 19800)))))
    layer = 'fine'
    $('grid').checked = $('drainage').checked = false
    return true
  }
  $('nextImpact').onclick = () => {
    const list = source.impacts.filter((c) => !c.member && c.style === site.feature && c.buried < 0.95)
    const next = list[(list.findIndex((c) => c.id === site.event) + 1) % list.length]
    if (next && focusImpact(next.style, next.id)) draw()
  }
  function focusFeature(name, id) {
    if (styles.includes(name)) return focusImpact(name)
    let up, info, ventId
    if (name === 'impact' || name === 'gorge') {
      const isImpact = name === 'impact'
      const list = isImpact ? source.impacts : source.gorges
      const sorted = isImpact ? list : [...list].sort((a, b) => b.depthM - a.depthM)
      const record =
        sorted.find(
          (v) =>
            Math.max(...v.up.map(Math.abs)) > 0.82 &&
            (!isImpact || (v.peak && v.rim * v.radiusM > 17000 && source.ground(v.up) > 0)),
        ) ?? sorted[0]
      if (!record) return false
      up = record.up
      info = isImpact
        ? 'Impact ' + record.id + ' · Rim radius ' + format(record.radiusM * record.rim)
        : 'Gorge ' + record.id + ' · Nominal depth ' + format(record.depthM)
      level = isImpact ? Math.round(Math.log2(record.radius * 12500)) : 8
    } else if (name === 'fracture') {
      const trace =
        source.fractures.find(
          (f) =>
            f.widthM > 6000 &&
            f.curve.length > 50 &&
            f.depthM > 140 &&
            source.geologyAt(f.curve[Math.floor(f.curve.length / 2)]).convergence < 0.05,
        ) ?? source.fractures[0]
      if (!trace) return false
      up = trace.curve[Math.floor(trace.curve.length / 2)]
      info =
        'Fracture ' + trace.id + ' · Group ' + trace.group + ' · Groove depth up to ' + format(trace.depthM)
      level = Math.max(0, Math.min(13, Math.round(Math.log2((100000 * trace.widthM) / source.radiusM))))
    } else if (name === 'volcano' || name === 'summit' || name === 'shield' || name === 'fields') {
      const list = source.vents.filter((v) => source.ground(v.up) > 0.7 * v.reliefM)
      list.sort((a, b) => b.reliefM - a.reliefM)
      const vent =
        source.vents.find((v) => v.id === id) ??
        (name === 'fields' ? source.vents.find((v) => v.form === 'basalt steps') : null) ??
        (name === 'shield'
          ? (source.vents.find((v) => v.shield && v.id === 26053) ?? source.vents.find((v) => v.shield))
          : null) ??
        (name === 'summit' ? source.vents.find((v) => v.id === 57365) : null) ??
        list.find((v) => Math.abs(v.up[1]) < 0.55 && v.type === 'cone') ??
        list[0] ??
        source.vents[0]
      if (!vent) return false
      up = vent.up
      ventId = vent.id
      info =
        (vent.shield ? 'Giant shield · ' + format(vent.shield.extentM) + ' reach · ' : '') +
        ventLabel(vent) +
        ' ' +
        vent.id +
        (vent.type === 'province' ? ' · Plate ' : ' · Plates ') +
        vent.plates.join(' / ') +
        ' · Radius ' +
        format(vent.radiusM)
      level = Math.max(
        0,
        Math.min(
          13,
          Math.round(
            Math.log2(
              vent.shield
                ? vent.shield.radius * 19000
                : vent.radius * (vent.type === 'province' ? 21500 : 15000),
            ),
          ),
        ),
      )
    } else {
      const water = source.surfaceWater()
      const body =
        water?.bodies.find(
          (b) => b.kind === name && Math.max(...water.points[b.bottom].map(Math.abs)) > 0.8,
        ) ?? water?.bodies.find((b) => b.kind === name)
      if (!body) return false
      up = water.points[body.bottom]
      info =
        'Basin ' +
        body.bottom +
        ' · Floor ' +
        fixed(body.floor) +
        ' · ' +
        (name === 'dry' ? 'Exposed bed' : 'Water ' + fixed(body.level)) +
        ' · Sill ' +
        fixed(body.spill)
      level = name === 'lake' ? 11 : 10
    }
    site = { ...locate(up), info, feature: name, ventId }
    $('grid').checked = false
    $('drainage').checked = ['lake', 'dry', 'overflow'].includes(name)
    layer = 'fine'
    return true
  }

  function display() {
    for (const b of scope.querySelectorAll('[data-layer]'))
      b.setAttribute('aria-pressed', layer === b.dataset.layer)
    const { low, high, delta, fine, maxDelta } = surface
    const parent = layer === 'parent'
    $('scale').textContent =
      'L' +
      (parent ? level + 1 : level) +
      ' · ' +
      format(surface.widthM / (parent ? surface.parent : fine).w) +
      ' / step'
    const material = layer === 'materials'
    const channel = $('channel').value
    const field = channel && layer === 'fine' && source.geologyAt
    $('channel').disabled = !source.geologyAt || params.right === 'flat'
    const network = source.drainage()
    const show = !field && network && $('drainage').checked && layer !== 'delta' && !material
    const water = show && source.surfaceWater()
    const sample = material ? source.sampler() : null
    inspect = field
      ? (up) => reading(channel, source.geologyAt(up))
      : material
        ? (up) =>
            sample(up)
              .weights.map((v, i) => v + ' ' + families[i])
              .join(' · ')
        : water
          ? (up) => {
              const h = source.ground(up)
              const pool = water.sample(up, h)
              if (!pool) return h <= 0 ? 'Ocean' : 'Land'
              return (
                'Basin ' +
                pool.body.bottom +
                ' · ' +
                (pool.depthM ? fixed(pool.depthM) + ' deep' : 'Exposed bed')
              )
            }
          : null
    $('legend').hidden = !material
    $('drainage').disabled = !!field || !network || material || layer === 'delta'
    if (layer === 'delta') paint(ctx('relief'), { ...fine, data: delta }, 0, maxDelta, true)
    else
      paint(
        ctx('relief'),
        parent ? surface.parent : fine,
        low,
        high,
        false,
        field
          ? (u, v) => tint(channel, source.geologyAt(view.position(u, v)))
          : material
            ? (u, v) => lithosColor(sample(view.position(u, v)).weights)
            : water
              ? (u, v, h) => basinColor(water.sample(view.position(u, v), h))
              : terrainTint(low, high),
      )
    let hint =
      layer === 'delta'
        ? 'Child height minus interpolated parent. Teal is higher, amber is lower.'
        : (level ? 'Select a point to zoom in.' : 'Select a point to recenter.') +
          ' Move across the terrain to inspect a section.'
    if (field) hint = legend(channel)
    if (material) hint = 'Lithos placement weights · Surface B · Tick ' + params.tick
    if (water) {
      if (level >= 9) riverLines(water)
      hint =
        'Blue inland water · Sand exposed bed · ' +
        (level >= 9 ? 'Cyan regional rivers' : 'Zoom out to L9 to see regional rivers')
    } else if (show) {
      if (level >= 9) routes(network)
      hint =
        level >= 9 ? 'Arrows show coarse potential drainage.' : 'Zoom out to L9 to see regional drainage.'
    }
    if (source.terrainId.includes('/relief-v1/') && !field && !material)
      hint = 'Remixed relief · ' + params.detailPct + '% · ' + hint
    if (source.terrainId.includes('/coast-90m-v1')) {
      hint =
        'Local 90 m prediction · ' +
        (field
          ? 'Layer shows the procedural substrate. '
          : 'Outside the patch, relief returns to procedural terrain. ') +
        hint
    }
    if (site.info) hint = site.info + ' · ' + hint
    $('hint').textContent = hint
    marks()
  }
  function ventLabel(v) {
    return (v.round ? 'Round ' : '') + (v.form ?? v.type)
  }
  $('ventPick').onchange = (e) => {
    if (e.target.value && focusFeature('volcano', Number(e.target.value))) draw()
  }
  function draw(replay = false) {
    $('ventPick').value = site.ventId ?? ''
    $('survey').hidden = true
    $('showMap').setAttribute('aria-pressed', 'false')
    const old = surface
    view = windowFor(site, level)
    surface = review(source, view)
    pointer = [
      clamp((site.x / view.scale - view.left) / cols),
      clamp((site.z / view.scale - view.top) / rows),
    ]
    for (const b of scope.querySelectorAll('[data-site]'))
      b.setAttribute(
        'aria-pressed',
        site === (localSites[b.dataset.site] ?? sites[b.dataset.site]) && level === site.level,
      )
    for (const b of scope.querySelectorAll('[data-water],#volcano,#impact,#gorge,#fracture'))
      b.setAttribute('aria-pressed', site.feature === (b.dataset.water ?? b.id))
    for (const b of scope.querySelectorAll('[data-impact]'))
      b.setAttribute('aria-pressed', site.feature === b.dataset.impact)
    const root = source.impacts.find((c) => c.id === site.event)
    $('nextImpact').disabled = !root
    $('ages').textContent = root
      ? 'Event ' +
        root.event +
        ' · Wear before ' +
        Math.round(100 * root.pre) +
        '% · After ' +
        Math.round(100 * root.post) +
        '%' +
        (root.buried ? ' · Buried ' + Math.round(100 * root.buried) + '%' : '')
      : ''
    $('level').value = 13 - level
    $('out').disabled = level === 13
    $('in').disabled = !level
    $('wet').textContent = (surface.wet * 100).toFixed(1) + '%'
    $('offset').textContent = format(surface.maxDelta)
    for (const [id, error] of [
      ['edges', surface.edgeError],
      ['same', surface.parentError],
    ]) {
      $(id).className = error ? 'fail' : 'pass'
      $(id).textContent = error ? format(error) : 'Exact match'
    }
    const same =
      replay && ['fine', 'parent'].every((k) => surface[k].data.every((v, i) => v === old[k].data[i]))
    $('report').textContent = replay
      ? same
        ? 'Both grids reproduced exactly.'
        : 'Heights changed on replay.'
      : '12 parents · 48 children · ' +
        surface.parent.data.length.toLocaleString('en-US') +
        ' shared vertices'
    $('report').className = replay ? (same ? 'pass' : 'fail') : ''
    display()
  }
  function vectors() {
    $('survey').hidden = false
    $('showMap').setAttribute('aria-pressed', 'true')
    showMap(
      source.geologicMap(),
      (up, event, ventId) => {
        if (ventId !== undefined) {
          if (focusFeature('volcano', ventId)) draw()
          return
        }
        if (event !== undefined) {
          const root = source.impacts.find((c) => c.id === event)
          focusImpact(root.style, event)
          $('history').checked = true
          draw()
          return
        }
        site = locate(up)
        level = 9
        draw()
      },
      scope,
    )
  }
  $('showMap').onclick = () => ($('survey').hidden ? vectors() : draw())
  for (const [id, label] of Object.entries({ ...landformControls, featureSeed: 'Feature seed' })) {
    const field = document.createElement('label')
    const seed = id === 'featureSeed'
    field.innerHTML =
      label +
      '<input id="' +
      id +
      '" type="' +
      (seed ? 'number' : 'range') +
      '" min="0" max="' +
      landformLimit(id) +
      '" step="1" required>' +
      (seed ? '' : '<output></output>')
    $('knobs').append(field)
    const el = $(id)
    if (!seed) el.oninput = () => (el.nextElementSibling.value = el.value + '%')
    el.onchange = () => {
      if (!el.checkValidity()) {
        el.value = params[id]
        return
      }
      const next = { ...params, [id]: el.valueAsNumber }
      if (site.ventId !== undefined) return start(next, 'volcano')
      if (['impact', 'gorge'].includes(site.feature)) {
        site = { ...site, feature: undefined, info: undefined }
      }
      start(next, styles.includes(site.feature) ? site.feature : null)
    }
  }
  let localSites
  function start(p, feature = site.feature, fresh = false) {
    p = { ...landformDefaults, ...p }
    const base = tileSource(p)
    const patch = (activePatch = patchFor?.(base))
    const next = patch ? tileSource(p, patch) : base
    if (patch) $('drainage').checked = false
    const match = Object.keys(sites).find((name) => sites[name] === site)
    sites = ['plates', 'volcanic'].includes(p.geology) ? plateSites : originalSites
    localSites = !patch && sites === plateSites ? landmarks(next) : sites
    for (const b of scope.querySelectorAll('[data-site]'))
      b.disabled = b.dataset.site !== 'seam' && !localSites[b.dataset.site]
    if (fresh) {
      site = localSites.coast ?? localSites.ridge
      level = site.level
      layer = 'fine'
      $('channel').value = ''
      $('grid').checked = $('drainage').checked = false
      $('survey').hidden = true
      feature =
        p.shellPct && p.fracturePct && next.fractures.length && !p.coverage
          ? 'fracture'
          : p.geology === 'volcanic' && next.vents.length
            ? 'volcano'
            : !p.coverage && next.impacts.length
              ? 'impact'
              : null
    } else if (match) site = sites[match]
    else if (!feature) site = { face: site.face, x: site.x, z: site.z, fold: site.fold }
    $('geology').value = p.geology ?? 'orbis'
    source = next
    params = p
    if (!source.geologyAt || p.right === 'flat') $('channel').value = ''
    changed?.(p)
    $('seed').value = p.landSeed
    $('world').textContent = p.world + ' · Surface B'
    $('error').textContent = ''
    for (const b of scope.querySelectorAll('[data-water]'))
      b.disabled = p.medium !== 'water' || p.right === 'dry' || !p.coverage || p.coverage === 100
    const enabled = sites === plateSites && p.right !== 'flat' && p.peakKm > 0
    const picker = $('ventPick')
    picker.hidden = !enabled || !source.vents.length
    picker.replaceChildren(new Option('Choose vent…', ''))
    picker.firstChild.disabled = true
    const labels = source.vents.map(
      (v) =>
        new Option(
          (v.shield ? 'Giant · ' : v.type === 'province' ? 'Field · ' : '') + ventLabel(v) + ' ' + v.id,
          String(v.id),
        ),
    )
    picker.append(...labels.sort((a, b) => a.text.localeCompare(b.text)))
    $('fracture').disabled = !enabled || !source.fractures.length
    $('impactSites').hidden = !enabled || !source.impacts.length
    for (const b of scope.querySelectorAll('[data-impact]')) {
      b.disabled = !source.impacts.some((c) => c.style === b.dataset.impact)
      b.onclick = () => {
        if (focusImpact(b.dataset.impact)) draw()
      }
    }
    $('tuning').hidden = !enabled
    $('showMap').disabled = !enabled
    $('volcano').disabled = $('impact').disabled = !p.peakKm || p.right === 'flat'
    $('gorge').disabled = $('impact').disabled || p.medium === 'none' || !p.coverage || p.coverage === 100
    for (const id of Object.keys(landformDefaults)) {
      const el = $(id)
      el.value = p[id]
      if (el.nextElementSibling) el.nextElementSibling.value = p[id] + '%'
      el.disabled =
        (['provincePct', 'shieldPct', 'ventVariety', 'resurfacePct'].includes(id) &&
          p.geology !== 'volcanic') ||
        ((id === 'marginPct' || id === 'gorgePct') && $('gorge').disabled)
    }
    const selected = styles.includes(feature) && source.impacts.find((c) => c.id === site.event)
    if (selected) focusImpact(selected.style, selected.id)
    else if (feature && !focusFeature(feature, site.ventId)) {
      site = sites.coast
      level = site.level
      $('error').textContent = 'This planet has no matching feature.'
    }
    overviewImage(base)
    if (!$('survey').hidden && enabled && !feature) vectors()
    else draw()
  }
  function pick(canvas, e) {
    const box = canvas.getBoundingClientRect()
    return [clamp((e.clientX - box.left) / box.width), clamp((e.clientY - box.top) / box.height)]
  }
  for (const b of scope.querySelectorAll('[data-layer]'))
    b.onclick = () => {
      $('channel').value = ''
      layer = b.dataset.layer
      display()
    }
  for (const b of scope.querySelectorAll('[data-site]'))
    b.onclick = () => {
      site = localSites[b.dataset.site] ?? sites[b.dataset.site]
      level = site.level
      draw()
    }
  for (const b of scope.querySelectorAll('[data-water]'))
    b.onclick = () => {
      if (!focusFeature(b.dataset.water)) {
        $('error').textContent = 'No matching basin on this planet.'
        return
      }
      $('error').textContent = ''
      draw()
    }
  $('fracture').onclick = () => {
    if (focusFeature('fracture')) draw()
  }
  for (const [name, key, amount] of [
    ['impact', 'impactDensity', 35],
    ['gorge', 'gorgePct', 100],
  ]) {
    $(name).onclick = () => {
      if (!params[key] || sites === originalSites)
        start(
          { ...params, geology: sites === originalSites ? 'plates' : params.geology, [key]: amount },
          name,
        )
      else if (focusFeature(name)) draw()
      else $('error').textContent = 'No matching feature on this planet.'
    }
  }
  $('volcano').onclick = () => {
    if (params.geology !== 'volcanic') start({ ...params, geology: 'volcanic', ventVariety: 95 }, 'volcano')
    else if (focusFeature('volcano')) draw()
    else $('error').textContent = 'No matching volcano on this planet.'
  }
  $('in').onclick = () => {
    level--
    draw()
  }
  $('out').onclick = () => {
    level++
    draw()
  }
  $('level').oninput = (e) => {
    level = 13 - Number(e.target.value)
    draw()
  }
  $('grid').onchange = marks
  $('drainage').onchange = display
  $('replay').onclick = () => {
    source = tileSource(params, activePatch)
    draw(true)
  }
  $('mark').parentNode.onpointermove = (e) => {
    pointer = pick($('chart'), e)
    marks()
  }
  $('chart').addEventListener(
    'wheel',
    (e) => {
      if (!e.deltaY || e.ctrlKey) return
      const next = Math.min(13, Math.max(0, level + Math.sign(e.deltaY)))
      if (next === level) return
      e.preventDefault()
      if (next < level) site = locate(view.position(...pick($('chart'), e)))
      level = next
      draw()
    },
    { passive: false },
  )
  $('chart').onclick = (e) => {
    site = locate(view.position(...pick($('chart'), e)))
    level = Math.max(0, level - 1)
    draw()
  }
  $('map').onclick = (e) => {
    const [u, v] = pick($('map'), e),
      lon = (u - 0.5) * 2 * Math.PI,
      lat = (0.5 - v) * Math.PI
    site = locate([Math.sin(lon) * Math.cos(lat), Math.sin(lat), Math.cos(lon) * Math.cos(lat)])
    level = 11
    draw()
  }
  $('geology').onchange = (e) =>
    start(
      {
        ...params,
        geology: e.target.value,
        ventVariety: e.target.value === 'volcanic' ? params.ventVariety || 95 : 0,
      },
      site.ventId !== undefined ? null : site.feature,
    )
  $('seed').onchange = (e) => {
    if (e.target.checkValidity()) start({ ...params, landSeed: e.target.valueAsNumber })
    else e.target.value = params.landSeed
  }
  $('load').onclick = () => $('file').click()
  $('file').onchange = async (e) => {
    try {
      const data = JSON.parse(await e.target.files[0].text())
      if (data.tool !== 'Mundus' || data.version !== 1) throw Error('Choose a v1 planet.')
      start({ ...preset(data.params.world), ...data.params })
    } catch (err) {
      $('error').textContent = err.message
    }
    e.target.value = ''
  }
  if (changed)
    return {
      snapshot() {
        const { x, z, face, fold } = site
        return {
          face,
          x,
          z,
          fold,
          level,
          layer,
          channel: $('channel').value,
          grid: $('grid').checked,
          drainage: $('drainage').checked,
        }
      },
      update(p, { up, feature, channel, diffusion, saved, fresh = false } = {}) {
        if (saved) {
          const { x, z, face, fold } = saved
          if (
            !Number.isInteger(face) ||
            face < 0 ||
            face > 5 ||
            ![x, z].every((n) => Number.isFinite(n) && n >= 0 && n <= pages) ||
            !Number.isInteger(saved.level) ||
            saved.level < 0 ||
            saved.level > 13
          )
            throw Error('Invalid terrain view')
          site = { face, x, z, fold: face === 2 && x === pages && !!fold }
          level = saved.level
          $('survey').hidden = true
          $('grid').checked = !!saved.grid
          $('drainage').checked = !!saved.drainage
          $('channel').value = isChannel(saved.channel) ? saved.channel : ''
          layer = ['fine', 'parent', 'delta', 'materials'].includes(saved.layer) ? saved.layer : 'fine'
          return start(p, null)
        }
        if (diffusion) {
          site = plateSites.coast
          level = 6
          layer = 'fine'
          $('survey').hidden = true
          $('grid').checked = false
          $('drainage').checked = false
          feature = null
        }
        if (up) {
          site = locate(up)
          level = 10
          layer = 'fine'
          $('survey').hidden = true
          $('grid').checked = false
        }
        if (channel !== undefined) {
          $('channel').value = isChannel(channel) ? channel : ''
          layer = 'fine'
        }
        if (feature === 'single' || feature === 'pair') $('history').checked = true
        start(
          p,
          up || diffusion ? null : feature === undefined ? site.feature : feature,
          fresh && !up && !diffusion && !feature && !channel,
        )
      },
      position() {
        return view.position(...pointer)
      },
      channel() {
        return $('channel').value
      },
    }
  try {
    const name = location.hash.slice(1)
    if (name === 'shell') start(preset('Fractured ice'), 'fracture')
    else if (name === 'fields')
      start(
        {
          ...preset('Bare rock'),
          landSeed: 29,
          radiusKm: 6371,
          geology: 'volcanic',
          ventVariety: 95,
          provincePct: 100,
          peakKm: 5,
          wearPct: 65,
        },
        name,
      )
    else if (name === 'shield')
      start({ ...preset('Bare rock'), geology: 'volcanic', ventVariety: 95, shieldPct: 100, peakKm: 7 }, name)
    else if (name === 'summit')
      start({ ...preset('Snow line'), geology: 'volcanic', ventVariety: 95, wearPct: 45 }, name)
    else if (name === 'dust') {
      $('history').checked = true
      site = { ...site, event: 172 }
      start(preset('Dust plains'), 'single')
    } else if (styles.includes(name) || name === 'moon') {
      $('history').checked = true
      start(preset('Lunar highlands'), name === 'moon' ? 'pair' : name)
    } else if (name === 'geology') {
      $('survey').hidden = false
      start(example.params)
    } else if (name === 'weathered')
      start({ ...preset('Snow line'), geology: 'volcanic', ventVariety: 95, wearPct: 90 }, 'volcano')
    else if (name === 'impact')
      start({ ...preset('Bare rock'), geology: 'plates', impactDensity: 65, wearPct: 30 }, name)
    else if (name === 'gorge') start({ ...preset('Snow line'), geology: 'plates', gorgePct: 100 }, name)
    else if (name === 'materials') {
      start({ ...preset('Snow line'), geology: 'volcanic', ventVariety: 95 }, 'volcano')
      layer = 'materials'
      display()
    } else if (['lake', 'dry', 'overflow', 'volcano'].includes(name))
      start(
        {
          ...preset('Snow line'),
          geology: name === 'volcano' ? 'volcanic' : 'plates',
          ventVariety: name === 'volcano' ? 95 : 0,
        },
        name,
      )
    else if (location.hash === '#plates') start({ ...preset('Snow line'), geology: 'plates' })
    else {
      const p = location.hash ? JSON.parse(decodeURIComponent(location.hash.slice(1))) : preset('Snow line')
      const lunar =
        (p.surfaceFamily === 'cratered' || p.surfaceFamily === 'dust') &&
        p.geology !== 'orbis' &&
        p.impactDensity > 0 &&
        p.right !== 'flat' &&
        p.peakKm
      $('history').checked = !!lunar
      start(
        p,
        p.fracturePct && p.geology !== 'orbis' && p.right !== 'flat' && p.peakKm
          ? 'fracture'
          : lunar
            ? 'single'
            : null,
        !!p.detailPct,
      )
    }
  } catch (err) {
    start(preset('Snow line'))
    $('error').textContent = err.message + ' · Showing Snow line.'
  }
}
