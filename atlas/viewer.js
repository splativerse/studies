import { wavelength } from './wavelength.js'
import { selectBand, bandDefaults, validateBand } from './spectral.js'
import { softwareRenderer } from './software.js'
import { $, fmt, button, save, setup } from './ui.js'
import { stride } from './field.js'
import { renderer } from './gaussian.js'
import { ply, packet } from './export.js'
const pc = { km: 1 / 3.08567758e13, AU: 1 / 206264.806, pc: 1, kpc: 1000, Mpc: 1e6 }
export function viewer(study, catalog, generate, anatomy = null, instrument = null) {
  let subset
  const el = $('view')
  let render,
    field,
    p,
    buildTime,
    frame = 0,
    running = false,
    benchmark = 0,
    prev = 0
  try {
    render = renderer(el, anatomy?.extension)
  } catch (e) {
    console.warn(e.message + ' Using the software projector.')
  }
  const keys = Object.keys(catalog)
  const limits = {
    ...anatomy?.limits,
    zoom: [0.45, 6, 0.01],
    exposure: [0.05, 5, 0.05],
    slice: [0.02, 2, 0.01],
    power: [0, 5, 0.05],
    opacity: [0, 5, 0.05],
    detail: [0, 1, 0.01],
    backlight: [0, 2, 0.01],
    spread: [0.3, 1.8, 0.05],
    structure: [0.35, 2, 0.05],
  }
  function control(box, k, title) {
    const label = document.createElement('label'),
      slider = document.createElement('input'),
      out = document.createElement('output')
    label.className = 'control'
    const [min, max, step] = limits[k]
    Object.assign(slider, { type: 'range', id: k, min, max, step })
    out.id = k + 'Value'
    slider.oninput = () => {
      p[k] = +slider.value
      readout()
      if (box === 'shape' || box === 'curveControls' || (box === 'popControls' && k !== 'dust')) rebuild()
      else interact()
    }
    label.append(out, title, slider)
    $(box).append(label)
  }
  control('look', 'zoom', 'Zoom')
  control('look', 'exposure', 'Exposure')
  control('look', 'slice', 'Slice thickness')
  control('powerControls', 'power', 'Stellar power')
  control('powerControls', 'opacity', 'Obscuration')
  control('shape', 'spread', 'Thickness')
  control('shape', 'structure', 'Structure')
  control('shape', 'detail', 'Fine structure')
  control('look', 'backlight', 'Background emission')
  const band = wavelength(
    () => {
      filter()
      interact()
    },
    () => ({ study, settings: p }),
  )
  function filter() {
    subset = field
    if (anatomy) subset = anatomy.filter(field, p)
    const { data, scene } = selectBand(subset, p)
    band(p, data)
    subset = anatomy?.prepare ? anatomy.prepare(scene) : scene
  }
  if (anatomy)
    anatomy.init(
      control,
      () => p,
      () => {
        filter()
        draw()
      },
      () => {
        orbit(false)
        draw()
      },
      () => {
        refresh()
        interact()
      },
    )
  const base = (id) => ({
    ...bandDefaults,
    ...instrument?.defaults,
    ...anatomy?.defaults(id),
    id,
    seed: +$('seed').value,
    count: +$('budget').value,
    yaw: 0,
    pitch: catalog[id][3],
    zoom: 1,
    mode: 0,
    solo: 0,
    power: 1,
    opacity: 1,
    slice: 2,
    exposure: 1,
    detail: 0.28,
    backlight: 1,
    spread: 1,
    structure: 1,
    dark: id === 'dark',
  })
  function select(id) {
    const previous = p
    p = base(id)
    if (previous) {
      for (const key of ['nm', 'mono', 'kernel', 'coupling', 'gradient', 'mix', 'reach', 'bend'])
        if (key in previous) p[key] = previous[key]
    }
    if (id === 'belt' && instrument) p.offsetAt = 0.55
    if (id === 'web' || id === 'walls') {
      p.zoom = 0.87
      p.slice = 0.37
      p.exposure = 2
    }
    if (['spiral', 'pair', 'barred'].includes(id)) p.detail = 0.4
    if (anatomy?.isGalaxy?.(id)) p.exposure = 0.62
    if (id === 'supercluster') p.zoom = 0.82
    if (id === 'oort') p.exposure = 2.2
    refresh()
  }
  const buttons = keys.map((id) => {
    const b = button(catalog[id][0], () => select(id))
    $('classes').append(b)
    return b
  })
  function readout() {
    const [name, width, unit] = catalog[p.id]
    for (const k in limits) {
      $(k).value = p[k]
      $(k + 'Value').textContent =
        k === 'slice' ? (p.slice === 2 ? 'Full' : fmt(width * p.slice) + ' ' + unit) : fmt(p[k]) + '×'
    }
    const units = width / (Math.min(el.clientWidth, el.clientHeight) * 0.98 * p.zoom)
    const range = units * Math.min(135, el.clientWidth * 0.28)
    const factor = 10 ** Math.floor(Math.log10(range))
    const ruler = factor * [5, 2, 1].find((n) => factor * n <= range)
    if (p.id === 'web' || p.id === 'walls')
      $('structureValue').textContent = Math.round(12 + 24 * p.structure)
    if (p.id === 'cluster') $('structureValue').textContent = Math.round(350 * p.structure)
    if (anatomy) {
      if (p.arms !== undefined) $('armsValue').textContent = p.arms
      $('mixValue').textContent = Math.round(p.mix * 100) + '%'
    }
    if (['spiral', 'barred', 'flocculent', 'pair'].includes(p.id))
      $('structureValue').textContent = fmt((Math.atan(1 / (2.7 * p.structure)) * 180) / Math.PI) + '°'
    $('detailValue').textContent = Math.round(p.detail * 100) + '%'
    $('scale').textContent = fmt(ruler) + ' ' + unit
    $('rule').style.width = ruler / units + 'px'
  }
  const gl = el.getContext('webgl2')
  const ext = gl?.getExtension('WEBGL_debug_renderer_info')
  const software =
    !render || (ext && /swiftshader|llvmpipe|software/i.test(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)))
  const preview = document.createElement('canvas')
  preview.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'
  preview.hidden = true
  el.after(preview)
  const project = softwareRenderer(preview)
  // The sightline diagnostic needs an expanded CPU mixture. Keep the
  // compact GPU path while the instrument is offscreen.
  const visiblePanels = new Set()
  if (instrument?.panels) {
    const visibility = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visiblePanels.add(entry.target)
          else visiblePanels.delete(entry.target)
        }
        if (visiblePanels.size && field) draw()
      },
      { rootMargin: '100px' },
    )
    instrument.panels.forEach((panel) => visibility.observe(panel))
  }
  let previousProbe, previousField
  function display(motion) {
    if (instrument && (!instrument.panels || visiblePanels.size)) {
      const key = [p.yaw, p.pitch, p.nm].join()
      if (previousProbe !== key || field !== previousField) {
        instrument.show(anatomy?.bake(subset) ?? field, p)
        previousProbe = key
        previousField = field
      }
    }
    anatomy?.project(p)
    preview.hidden = !!render && !(motion && software)
    if (preview.hidden) render(subset, p)
    else project(anatomy?.bake(subset) ?? subset, p, motion ? 270 : 720)
  }
  let settle,
    moving = false
  function interact() {
    moving = true
    clearTimeout(settle)
    settle = setTimeout(() => {
      moving = false
      draw()
    }, 160)
    draw()
  }
  function draw() {
    if (!frame)
      frame = requestAnimationFrame((t) => {
        frame = 0
        if (running) {
          if (prev) {
            p.yaw += Math.min(t - prev, 80) * 0.00021
            $('speed').textContent = Math.round(1000 / (t - prev)) + ' fps'
          }
          prev = t
        }
        display(running || moving)
        if (running) draw()
      })
  }
  let timer
  function rebuild() {
    $('field').disabled = $('ply').disabled = true
    clearTimeout(timer)
    timer = setTimeout(refresh, 100)
  }
  function refresh() {
    clearTimeout(timer)
    $('field').disabled = $('ply').disabled = false
    p.seed = +$('seed').value
    const [name, width, units, pitch, material, text] = catalog[p.id]
    $('mode').value = p.mode
    $('budget').value = p.count
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', p.id === keys[i]))
    $('name').textContent = name
    $('title').textContent = name + '  /  ' + study.toUpperCase()
    $('size').textContent = fmt(width) + ' ' + units + ' across'
    $('caption').textContent = text
    $('material').textContent = material
    const t0 = performance.now()
    field = generate(p)
    if (field.morphology)
      $('material').textContent =
        field.morphology.name + ' · ' + field.morphology.branches + ' branches · ' + material
    buildTime = performance.now() - t0
    $('sourceLabel').hidden = field.lights.length < 2
    $('solo').value = p.solo
    $('light').hidden = !field.lights.length
    $('opacity').parentElement.hidden = !field.shadows.length
    $('lightInfo').textContent =
      field.lights.length +
      ' embedded source' +
      (field.lights.length > 1 ? 's' : '') +
      (field.shadows.length ? ' · ' + field.shadows.length + ' shadow lobes' : '')
    $('count').textContent =
      (field.rows.length / stride).toLocaleString('en-US') +
      ' splats' +
      (field.background ? ' + 880 behind' : '')
    $('bench').textContent = ''
    $('structure').parentElement.style.display = [
      'elliptical',
      'globular',
      'open',
      'irregular',
      'group',
      'supercluster',
      'lenticular',
      'ringGalaxy',
      'oort',
      'belt',
    ].includes(p.id)
      ? 'none'
      : 'block'
    $('structure').previousSibling.textContent = ['web', 'walls'].includes(p.id)
      ? 'Void count'
      : p.id === 'cluster'
        ? 'Member count'
        : study === 'cosmos'
          ? 'Arm pitch angle'
          : 'Distortion'
    $('detail').parentElement.style.display = ['globular', 'open'].includes(p.id) ? 'none' : 'block'
    $('backlight').parentElement.style.display = p.id === 'dark' ? 'block' : 'none'
    filter()
    readout()
    draw()
  }
  $('solo').onchange = () => {
    p.solo = +$('solo').value
    draw()
  }
  $('mode').onchange = () => {
    p.mode = +$('mode').value
    draw()
  }
  $('budget').onchange = () => {
    p.count = +$('budget').value
    refresh()
  }
  function orbit(on) {
    running = on
    prev = 0
    $('spin').textContent = on ? 'Ⅱ Pause' : '↻ Orbit'
    $('speed').textContent = ''
    draw()
  }
  $('spin').onclick = () => orbit(!running)
  $('reset').onclick = () => {
    orbit(false)
    p.yaw = 0
    p.pitch = catalog[p.id][3]
    p.zoom = ['web', 'walls'].includes(p.id) ? 0.87 : p.id === 'supercluster' ? 0.82 : 1
    readout()
    draw()
  }
  let pointer
  el.onpointerdown = (e) => {
    orbit(false)
    el.setPointerCapture(e.pointerId)
    pointer = [e.clientX, e.clientY]
  }
  el.onpointermove = (e) => {
    if (!el.hasPointerCapture(e.pointerId)) return
    p.yaw += (e.clientX - pointer[0]) * 0.009
    p.pitch += (e.clientY - pointer[1]) * 0.009
    pointer = [e.clientX, e.clientY]
    interact()
  }
  function zoom(k) {
    p.zoom = Math.min(6, Math.max(0.45, p.zoom * k))
    readout()
    interact()
  }
  el.onwheel = (e) => {
    e.preventDefault()
    zoom(Math.exp(-e.deltaY * 0.001))
  }
  el.onkeydown = (e) => {
    if (e.key === '+' || e.key === '=') zoom(1.1)
    else if (e.key === '-') zoom(0.9)
    else if (e.key.startsWith('Arrow')) {
      e.preventDefault()
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') p.pitch += e.key === 'ArrowUp' ? 0.1 : -0.1
      else p.yaw += e.key === 'ArrowLeft' ? 0.1 : -0.1
      draw()
    }
  }
  $('benchmark').onclick = () => {
    if (benchmark) return
    orbit(false)
    benchmark = 1
    const samples = [],
      original = p.yaw,
      scene = field
    let last = 0
    const target = 50
    $('benchmark').disabled = true
    function run(t) {
      if (field !== scene) {
        benchmark = 0
        $('benchmark').disabled = false
        return
      }
      if (last && benchmark > 6) samples.push(t - last)
      last = t
      p.yaw = original + Math.sin((benchmark * Math.PI) / target) * 0.32
      display(true)
      if (++benchmark <= target) {
        requestAnimationFrame(run)
        return
      }
      p.yaw = original
      draw()
      samples.sort((a, b) => a - b)
      const median = samples[Math.floor(samples.length / 2)],
        slow = samples[Math.floor(samples.length * 0.95)]
      $('bench').textContent =
        'Build ' +
        fmt(buildTime) +
        ' ms · median ' +
        fmt(median) +
        ' ms (' +
        Math.round(1000 / median) +
        ' fps) · p95 ' +
        fmt(slow) +
        ' ms · ' +
        (software ? 'CPU ' + preview.width + ' × ' + preview.height : 'WebGL ' + el.width + ' × ' + el.height)
      $('benchmark').disabled = false
      benchmark = 0
    }
    requestAnimationFrame(run)
  }
  $('field').onclick = () => save(p.id + '-' + p.seed + '-field.json', packet(field, p, catalog[p.id], study))
  $('ply').onclick = () => {
    const link = document.createElement('a')
    const full = p.mono ? selectBand(field, { ...p, layer: '' }).scene : field
    link.href = URL.createObjectURL(
      new Blob([ply(anatomy?.bake(full, p) ?? full, p)], { type: 'application/octet-stream' }),
    )
    link.download = p.id + '-' + p.seed + '.ply'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 2000)
  }
  setup(
    study,
    () => ({ seed: p.seed, settings: p }),
    (d) => {
      const s = {
        ...bandDefaults,
        ...instrument?.defaults,
        ...anatomy?.defaults(d.settings.id),
        detail: 0.28,
        backlight: 1,
        ...d.settings,
      }
      validateBand(s)
      instrument?.validate(s)
      if (anatomy) anatomy.validate(s)
      if (
        !Number.isInteger(s.solo) ||
        s.solo < 0 ||
        s.solo > (s.id === 'nursery' ? 4 : 0) ||
        !keys.includes(s.id) ||
        ![2000, 8000, 24000, 64000].includes(s.count) ||
        ![0, 1, 2].includes(s.mode) ||
        !Number.isFinite(s.yaw) ||
        !Number.isFinite(s.pitch)
      )
        throw Error()
      for (const [k, [min, max]] of Object.entries(limits))
        if (!Number.isFinite(s[k]) || s[k] < min || s[k] > max) throw Error()
      orbit(false)
      p = { ...s, dark: s.id === 'dark' }
    },
    refresh,
  )
  window.addEventListener('resize', () => {
    readout()
    draw()
  })
  select(instrument?.initial ?? (keys.includes(location.hash.slice(1)) ? location.hash.slice(1) : keys[0]))
  window.addEventListener('hashchange', () => {
    const id = location.hash.slice(1)
    if (keys.includes(id)) select(id)
  })
  // Render the small comparison views only on approach. Reuse one GL context.
  const ordered = [...keys].sort(
    (a, b) => catalog[a][1] * pc[catalog[a][2]] - catalog[b][1] * pc[catalog[b][2]],
  )
  const observer = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return
    observer.disconnect()
    const mini = document.createElement('canvas')
    mini.style.cssText = 'position:absolute;left:-600px;top:0;width:168px;height:115px'
    document.body.append(mini)
    const paint = render ? renderer(mini, anatomy?.extension) : softwareRenderer(mini)
    function next() {
      const id = ordered.shift()
      if (!id) {
        mini.remove()
        return
      }
      const [name, width, unit] = catalog[id]
      const q = { ...base(id), seed: 1729, count: 2000 }
      if (id === 'web' || id === 'walls') q.slice = 0.45
      const raw = generate(q)
      const view = anatomy?.prepare ? anatomy.prepare(raw) : raw
      paint(render ? view : (anatomy?.bake(view) ?? view), q)
      const tile = button(name, () => {
        select(id)
        $('stage').scrollIntoView({ block: 'center' })
      })
      const img = document.createElement('canvas'),
        label = document.createElement('small')
      img.width = mini.width
      img.height = mini.height
      img.getContext('2d').drawImage(mini, 0, 0)
      label.textContent = fmt(width) + ' ' + unit
      tile.prepend(img)
      tile.append(label)
      $('shelf').append(tile)
      requestAnimationFrame(next)
    }
    next()
  })
  observer.observe($('shelf'))
}
