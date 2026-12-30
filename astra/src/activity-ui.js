import { wavelength } from '../../atlas/wavelength.js'
import { bandDefaults, validateBand, grid } from '../../atlas/spectral.js'
import { $, button, graph, line, facts, fmt } from '../../atlas/ui.js'
import { activity, wind, zones, variable, emission } from './activity.js'
import { render } from './star.js'
import { physical } from './model.js'

const sliders = {
  opening: ['Cut angle', 30, 180, 1, '°'],
  rough: ['Surface relief', 0, 100, 1, '%'],
  loss: ['Wind mass loss', -18, -4, 0.1, ' M☉/yr'],
  speed: ['Wind speed', 5, 3500, 5, ' km/s'],
  rotation: ['Rotation period', 0.1, 2000, 0.1, ' d'],
  field: ['Surface field', -2, 8, 0.1, ' G'],
  tilt: ['Dipole tilt in view', -85, 85, 1, '°'],
  xray: ['Corona / photosphere', -12, -3, 0.1, ''],
  flare: ['Flare component', 0, 100, 1, '%'],
  day: ['Day', 0, 800, 1, ''],
  pulse: ['Radius amplitude', 0, 10, 1, '%'],
  dust: ['Peak dust optical depth', 0, 5, 0.05, ''],
}
const modes = ['Surface', 'Cutaway', 'Outflow']
export function experiment(stars, selection, field) {
  let q,
    star,
    mode = location.hash === '#cutaway' ? 'Cutaway' : location.hash === '#wind' ? 'Outflow' : 'Surface'
  let narrow = false,
    timer,
    frame,
    play = false,
    last = 0
  const focus = { ...bandDefaults }
  const band = wavelength(
    () => update(true),
    () => ({ study: 'astra', star: star[0], q, focus }),
  )
  const controls = {}
  for (const [k, [name, min, max, step]] of Object.entries(sliders)) {
    const input = document.createElement('input'),
      label = document.createElement('label'),
      out = document.createElement('output')
    Object.assign(input, { id: k, type: 'range', min, max, step })
    input.oninput = () => {
      q[k] = +input.value
      update(true)
    }
    label.className = 'control'
    label.append(out, name, input)
    $(
      ['day', 'pulse', 'dust'].includes(k)
        ? 'varControls'
        : k === 'opening'
          ? 'zonesPanel'
          : k === 'rough'
            ? 'texture'
            : 'windControls',
    ).append(label)
    controls[k] = { input, out }
  }
  modes.forEach((m) =>
    $('starView').append(
      button(m, () => {
        mode = m
        update()
      }),
    ),
  )
  $('solar').onchange = spectrum
  $('band').onclick = () => {
    narrow = !narrow
    spectrum()
  }
  $('resetActivity').onclick = () => {
    q = activity(star)
    update()
  }
  function stop() {
    play = false
    cancelAnimationFrame(frame)
    $('vary').textContent = 'Play cycle'
  }
  $('vary').onclick = () => {
    if (play) {
      stop()
      update()
      return
    }
    play = true
    $('vary').textContent = 'Pause'
    last = performance.now()
    function tick(now) {
      if (now - last > 52) {
        q.day = (q.day + Math.round((now - last) * 0.048)) % 801
        last = now
        update(true)
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
  }
  function spectrum() {
    const { ctx: g, w, h } = graph('spectrum', 216)
    const x = (e) => 42 + ((w - 56) * (Math.log10(e) - (narrow ? -1 : -8))) / (narrow ? 3 : 16)
    const y = (v) =>
      h -
      36 -
      (h - 58) *
        Math.max(0, Math.min(1, (Math.log10(Math.max(1e-30, v)) + (narrow ? 4 : 16)) / (narrow ? 4 : 16)))
    const ink = getComputedStyle(document.body).color
    const grad = g.createLinearGradient(x(1.62), 0, x(3.26), 0)
    ;['#ff482e70', '#ffed4360', '#2ada8845', '#5168ff66'].forEach((v, i) => grad.addColorStop(i / 3, v))
    g.fillStyle = grad
    g.fillRect(x(1.62), 20, x(3.26) - x(1.62), h - 56)
    g.fillStyle = ink
    g.textAlign = 'right'
    for (const t of narrow ? [0, -1, -2, -3, -4] : [0, -4, -8, -12, -16]) {
      const top = y(10 ** t)
      line(
        g,
        ink,
        [
          [42, top],
          [w - 14, top],
        ],
        0.22,
      )
      g.fillText('1e' + t, 37, top + 4)
    }
    const temp = star[1] * (star[0] === 'Red supergiant' ? variable(q).temp : 1)
    band(focus, {
      quantity: 'Photospheric power per nm / total photospheric power',
      values: grid.map((n) => emission(1239.841984 / n, temp, q).thermal / n),
    })
    const curves = [
      ['total', getComputedStyle($('peak')).color],
      ['thermal', ink],
    ]
    if ($('solar').checked) curves.push(['solar', '#d98120'])
    for (const [key, color] of curves) {
      g.setLineDash(key === 'thermal' ? [4, 5] : key === 'solar' ? [1, 3] : [])
      const pts = []
      for (let j = 0; j <= 450; j++) {
        const e = 10 ** (narrow ? -1 + j / 150 : -8 + (16 * j) / 450)
        const v = key === 'solar' ? emission(e, 5772, q).thermal : emission(e, temp, q)[key]
        if (v > (narrow ? 1e-4 : 1e-16)) pts.push([x(e), y(v)])
        else if (pts.length) {
          line(g, color, pts, 2)
          pts.length = 0
        }
      }
      if (pts.length) line(g, color, pts, 2)
      g.setLineDash([])
    }
    g.textAlign = 'center'
    const ticks = narrow
      ? [
          [0.1, '0.1'],
          [1, '1'],
          [10, '10'],
          [100, '100'],
        ]
      : [
          [1e-7, 'Radio'],
          [1e-2, 'IR'],
          [30, 'UV'],
          [3000, 'X-rays'],
          [1e7, 'γ'],
        ]
    for (const [e, txt] of ticks) g.fillText(txt, x(e), 13)
    const step = narrow ? 1 : w < 470 ? 4 : 2
    for (let a = narrow ? -1 : -8; a <= (narrow ? 2 : 8); a += step) g.fillText('1e' + a, x(10 ** a), h - 20)
    g.fillText('Photon energy (eV) →', w / 2, h - 4)
    $('band').textContent = narrow ? 'Radio to gamma' : 'Zoom to optical'
    $('peak').textContent = 'Thermal peak · ' + fmt(3.92069 * 8.617333262e-5 * temp) + ' eV'
  }
  function variability() {
    const { ctx: g, w, h } = graph('cycle', 147)
    const x = (d) => 28 + (d * (w - 46)) / 800
    const y = (v) => h - 22 - ((h - 32) * v) / 1.5
    const ink = getComputedStyle(document.body).color
    g.fillStyle = ink
    g.textAlign = 'center'
    for (let d = 0; d <= 800; d += 200) g.fillText(d + ' d', x(d), h - 5)
    for (const v of [0, 0.5, 1, 1.5]) {
      line(
        g,
        ink,
        [
          [28, y(v)],
          [w - 18, y(v)],
        ],
        0.22,
      )
      g.fillText(String(v), 12, y(v) + 4)
    }
    for (const k of ['intrinsic', 'observed']) {
      g.setLineDash(k === 'intrinsic' ? [4, 4] : [])
      line(
        g,
        k === 'intrinsic' ? ink : '#d97637',
        Array.from({ length: 201 }, (_, i) => [x(i * 4), y(variable(q, i * 4)[k])]),
        2,
      )
    }
    line(g, ink, [
      [x(q.day), 10],
      [x(q.day), h - 22],
    ])
    const v = variable(q)
    $('relative').textContent = 'Intrinsic ' + fmt(v.intrinsic) + ' × · Viewed ' + fmt(v.observed) + ' ×'
  }
  function update(fast = false) {
    const idx = selection(),
      s = stars[idx]
    if (star !== s) {
      stop()
      q = activity(s)
      star = s
    }
    const red = star[0] === 'Red supergiant'
    $('variation').hidden = !red
    if (red) variability()
    for (const [k, { input, out }] of Object.entries(controls)) {
      input.value = q[k]
      out.textContent = fmt(['loss', 'field', 'xray'].includes(k) ? 10 ** q[k] : q[k]) + sliders[k][4]
    }
    for (const b of $('starView').children) b.setAttribute('aria-pressed', b.textContent === mode)
    $('zonesPanel').hidden = mode !== 'Cutaway'
    $('star').setAttribute('aria-label', star[0] + ' · ' + mode)
    $('zoneKey').innerHTML = zones(star)
      .map(
        ([name, edge, color]) =>
          '<div class="pair"><span><i style="background:' +
          color +
          '"></i>' +
          name +
          '</span><span>' +
          fmt(edge * 100) +
          '%</span></div>',
      )
      .join('')
    const stat = physical(star, 1, 0)
    const model = wind(stat, q)
    facts('windStats', {
      'Density at 10 R★': fmt(model.density) + ' kg/m³',
      'Wind power': fmt(model.windPower) + ' W',
      'Ideal dipole at 10 R★': fmt(model.dipoleAtTen) + ' G',
      'Wind / radiant power': fmt(model.windPower / (stat.luminosity * 3.828e26)),
    })
    $('regime').textContent = red
      ? 'Slow, clumpy outflow · cool supergiant'
      : star[0] === 'White dwarf'
        ? 'Compact remnant · weak wind scenario'
        : star[1] > 10000
          ? 'Hot star · radiative wind scenario'
          : star[3] < 0.35
            ? 'Cool, convective interior · magnetic activity scenario'
            : 'Cool star · magnetized wind scenario'
    spectrum()
    clearTimeout(timer)
    const paint = (low) =>
      render(
        $('star'),
        star,
        stat,
        q,
        mode,
        +$('seed').value + idx,
        +$('spots').value / 100,
        low,
        focus.mono ? focus.nm : null,
      )
    field({
      star,
      seed: (+$('seed').value + idx) >>> 0,
      spots: +$('spots').value / 100,
      nm: focus.mono ? focus.nm : null,
      q: { ...q },
    })
    paint(fast)
    if (fast) timer = setTimeout(() => paint(false), 180)
  }
  function load(idx, settings) {
    const current = stars[idx]
    const vals = activity(current)
    if (settings !== undefined) {
      if (!settings || !modes.includes(settings.mode) || typeof settings.narrow !== 'boolean') throw Error()
      for (const [k, [, min, max]] of Object.entries(sliders)) {
        const v = settings.q[k]
        if (!Number.isFinite(v) || v < min || v > max) throw Error()
        vals[k] = v
      }
    }
    stop()
    const wavelengthSettings = { ...bandDefaults, ...settings?.focus }
    validateBand(wavelengthSettings)
    Object.assign(focus, wavelengthSettings)
    $('solar').checked = !!settings?.solar
    star = current
    q = vals
    mode = settings?.mode ?? 'Surface'
    narrow = settings?.narrow ?? false
  }
  function save() {
    const temp = star[1] * (star[0] === 'Red supergiant' ? variable(q).temp : 1)
    return {
      mode,
      narrow,
      focus,
      solar: $('solar').checked,
      q,
      zones: zones(star),
      wind: wind(physical(star, 1, 0), q),
      variation: star[0] === 'Red supergiant' ? variable(q) : null,
      spectrum: Array.from({ length: 321 }, (_, i) => {
        const eV = 10 ** (-8 + i / 20)
        return { eV, ...emission(eV, temp, q) }
      }),
    }
  }
  function resize() {
    spectrum()
    if (!$('variation').hidden) variability()
  }
  return { update, save, load, resize }
}
