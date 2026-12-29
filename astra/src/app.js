import '../../atlas/escape.js'
import { stars, dwarfs, color, physical, radiance } from './model.js'
import { $, button, fmt, graph, line, facts, setup } from '../../atlas/ui.js'
import { noiseField, renderDisc, clamp } from '../../atlas/paint.js'
let index = dwarfs.length,
  points = [],
  lastSeed
const controls = ['distance', 'albedo', 'spots']
const params = () => controls.map((id) => +$(id).value)
const buttons = stars.map(([name], i) => {
  const b = button(name, () => {
    index = i
    update()
  })
  if (i < dwarfs.length) {
    b.prepend(document.createElement('canvas'))
    $('rack').append(b)
    b.style.gridArea = (i % 3) + 1 + ' / ' + (Math.floor(i / 3) + 1)
  } else $('others').append(b)
  return b
})
function disc(el, i, size, activity) {
  const [, temp, r] = stars[i],
    rgb = color(temp),
    n = noiseField(+$('seed').value + i)
  const scale = r > 10 ? 9 : 38
  renderDisc(el, size, (x, y, z) => {
    const grain = n(scale * x, scale * y, scale * z) + 0.48 * n(2 * scale * x, 2 * scale * y, 2 * scale * z)
    const spots = clamp((n(7 * x, 7 * y, 7 * z) + 0.18 * grain - 1 + activity * 0.86) * 6) * 0.75
    const f = (0.46 + 0.54 * z) * (0.98 + 0.14 * grain + 0.07 * n(x * 99, y * 99, z * 99)) * (1 - spots)
    return rgb.map((c) => c * f)
  })
  el.style.filter = 'drop-shadow(0 0 ' + (size > 100 ? 18 : 5) + 'px rgba(' + rgb.join(',') + ',.32))'
}
function diagram() {
  const { ctx: g, w, h } = graph('hr', Math.min(360, Math.max(255, innerWidth * 0.265)))
  const x = (t) => 43 + (Math.log(55000 / t) / Math.log(55)) * (w - 65)
  const y = (l) => 15 + ((6 - Math.log10(l)) / 12) * (h - 62)
  g.fillStyle = '#b0b5ce'
  g.textAlign = 'right'
  for (let v = -6; v <= 6; v += 2) {
    const j = y(10 ** v)
    line(g, '#36394d', [
      [40, j],
      [w - 15, j],
    ])
    g.fillText(v === 0 ? '1' : '1e' + v, 34, j + 4)
  }
  g.textAlign = 'center'
  for (const t of w < 470 ? [40000, 10000, 3000, 1000] : [40000, 20000, 10000, 6000, 3000, 1500, 1000]) {
    line(g, '#ffffff12', [
      [x(t), 13],
      [x(t), h - 44],
    ])
    g.fillText(fmt(t), x(t), h - 26)
  }
  g.fillText('Effective temperature (K)', w / 2, h - 6)
  points = stars.map((s) => {
    const { luminosity, T } = physical(s, 1, 0)
    return [x(T), y(luminosity)]
  })
  line(g, '#b2b4d055', points.slice(0, dwarfs.length), 2)
  for (const i of [...stars.keys(), index]) {
    const [u, v] = points[i]
    g.fillStyle = 'rgb(' + color(stars[i][1]).join(',') + ')'
    g.beginPath()
    g.arc(u, v, i === index ? 5 : 3.3, 0, 2 * Math.PI)
    g.fill()
    if (i !== index) continue
    g.beginPath()
    g.arc(u, v, 9, 0, 2 * Math.PI)
    g.strokeStyle = 'white'
    g.lineWidth = 1
    g.stroke()
    const left = u > w * 0.62
    g.textAlign = left ? 'right' : 'left'
    g.fillText(stars[i][0], u + (left ? -13 : 13), v + 4)
  }
}
function spectrum() {
  const { ctx: g, w, h } = graph('spectrum', 158)
  const nm = (f) => 40 * 125 ** f
  const x = (t) => 23 + ((w - 46) * Math.log(t / 40)) / Math.log(125)
  const c = getComputedStyle(document.body).color
  const grad = g.createLinearGradient(x(380), 0, x(750), 0)
  ;['#735aff40', '#4278ff44', '#26c36a44', '#f4c24840', '#ea603440'].forEach((v, i) =>
    grad.addColorStop(i / 4, v),
  )
  g.fillStyle = grad
  g.fillRect(x(380), 6, x(750) - x(380), h - 34)
  g.setLineDash([4, 4])
  for (const t of [5772, stars[index][1]]) {
    g.globalAlpha = t === 5772 && index !== dwarfs.length ? 0.6 : 1
    line(
      g,
      c,
      Array.from({ length: 201 }, (_, i) => [x(nm(i / 200)), h - 28 - (h - 40) * radiance(nm(i / 200), t)]),
      2,
    )
    g.setLineDash([])
  }
  g.globalAlpha = 1
  g.fillStyle = c
  g.textAlign = 'center'
  for (const a of [50, 150, 400, 1000, 4000]) g.fillText(a + ' nm', x(a), h - 8)
}
function orbit() {
  const [d, a] = params(),
    s = physical(stars[index], 10 ** d, a)
  $('au').textContent = fmt(10 ** d) + ' AU'
  $('reflect').textContent = fmt(100 * a) + '%'
  const inside = 10 ** d <= s.radiusAU
  facts('orbit', {
    'Incident flux': inside ? '—' : fmt(s.flux) + ' W/m²',
    Equilibrium: inside ? '—' : fmt(s.equilibrium) + ' K',
  })
  $('warning').textContent = inside
    ? 'This orbit lies inside the star. Increase the distance.'
    : 'Equal incident power to Earth at ' + fmt(s.equalFluxAU) + ' AU.'
}
function update() {
  if (lastSeed !== $('seed').value) {
    lastSeed = $('seed').value
    dwarfs.forEach((s, i) => disc(buttons[i].firstChild, i, 80, 0))
  }
  buttons.forEach((b, i) => b.setAttribute('aria-pressed', i === index))
  const s = physical(stars[index], 1, 0)
  $('family').textContent = s.id
  $('type').textContent = stars[index][4] || 'Main sequence · dwarf reference'
  facts('facts', {
    'Effective temperature': s.T.toLocaleString('en-US') + ' K',
    Luminosity: fmt(s.luminosity) + ' L☉',
    Radius: fmt(s.R) + ' R☉',
    Mass: fmt(s.M) + ' M☉',
  })
  $('peak').textContent = 'Peak · ' + fmt(s.peak) + ' nm'
  $('spotsRead').textContent = $('spots').value
  disc($('star'), index, 310, +$('spots').value / 100)
  diagram()
  spectrum()
  orbit()
}
$('hr').onclick = (e) => {
  const ds = points.map(([x, y]) => Math.hypot(e.offsetX - x, e.offsetY - y))
  index = ds.indexOf(Math.min(...ds))
  update()
}
$('spots').oninput = update
$('distance').oninput = $('albedo').oninput = orbit
$('equal').onclick = () => {
  $('distance').value = Math.log10(physical(stars[index], 1, 0).equalFluxAU)
  orbit()
}
window.addEventListener('resize', () => {
  diagram()
  spectrum()
})
window.addEventListener('themechange', spectrum)
setup(
  'astra',
  () => ({
    seed: +$('seed').value,
    index,
    settings: params(),
    star: physical(stars[index], 10 ** params()[0], params()[1]),
  }),
  (d) => {
    if (
      !Number.isInteger(d.index) ||
      !stars[d.index] ||
      !controls.every(
        (k, i) => Number.isFinite(d.settings[i]) && d.settings[i] >= +$(k).min && d.settings[i] <= +$(k).max,
      )
    )
      throw Error()
    index = d.index
    controls.forEach((k, i) => ($(k).value = d.settings[i]))
  },
  update,
)
update()
