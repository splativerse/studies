import { $, button, graph, fmt, line, save } from './ui.js'
import { grid } from './spectral.js'
export function wavelength(change, recipe) {
  let state, series
  const box = $('wavelength')
  box.innerHTML = `<style>#lambdaPlot {cursor:crosshair;margin:10px 0}
#bandKeys {gap:5px}
#bandKeys button {flex:auto;padding:5px;font-size:12px}
#wavelength input[type=range] {margin:10px 0 14px}
</style><div class="pair"><h3>Rest-frame spectrum</h3><button id="spectrumSave">Spectrum ↓</button></div>
 <canvas class="plot" id="lambdaPlot" aria-label="2500 to 300 nanometers, increasing photon energy to the right"></canvas>
 <div class="pair"><label><input id="mono" type="checkbox"> Monochrome</label><output class="mono" id="lambdaRead"></output></div>
 <input id="nm" type="range" dir="rtl" min="300" max="2500" step="1" aria-label="Wavelength in nanometers">
 <div class="row" id="bandKeys"></div><p class="summary" id="bandNote"></p>`
  function pick(nm) {
    state.mono = true
    state.nm = nm
    change()
  }
  $('mono').onchange = () => {
    state.mono = $('mono').checked
    change()
  }
  $('nm').oninput = () => pick(+$('nm').value)
  const plot = $('lambdaPlot')
  plot.onclick = (e) =>
    pick(
      Math.max(300, Math.min(2500, Math.round(2500 - (2200 * (e.offsetX - 18)) / (plot.clientWidth - 36)))),
    )
  for (const [nm, label] of [
    [2166, 'Brγ'],
    [1282, 'Paβ'],
    [656, 'Hα'],
    [501, '[O III]'],
    [350, 'UV'],
  ]) {
    const b = button(label, () => pick(nm))
    b.title = nm + ' nm'
    $('bandKeys').append(b)
  }
  $('spectrumSave').onclick = () =>
    save('spectrum-' + state.nm + 'nm.json', {
      ...recipe(),
      quantity: series.quantity,
      weights: series.weights,
      selectedNm: state.nm,
      columns: ['nm', 'response'],
      samples: grid.map((n, i) => [n, series.values[i]]),
    })
  function draw() {
    if (!series) return
    const { ctx: g, w, h } = graph('lambdaPlot', 155)
    const x = (nm) => 18 + ((2500 - nm) / 2200) * (w - 36)
    const peak = Math.max(...series.values) || 1
    const y = (v) => h - 25 - (h - 46) * Math.sqrt(v / peak)
    const ink = getComputedStyle(box).color
    const accent = getComputedStyle($('lambdaRead')).color
    const grad = g.createLinearGradient(x(760), 0, x(380), 0)
    ;['#ff4c482b', '#ffc74833', '#1ccb9636', '#6b67f730'].forEach((c, i) => grad.addColorStop(i / 3, c))
    g.fillStyle = grad
    g.fillRect(x(760), 16, x(380) - x(760), h - 40)
    g.fillStyle = ink
    g.textAlign = 'center'
    for (const n of w < 390 ? [2500, 1600, 900, 300] : [2500, 2000, 1500, 1000, 700, 300]) {
      line(g, ink, [
        [x(n), h - 24],
        [x(n), h - 20],
      ])
      g.fillText(String(n), x(n), h - 6)
    }
    g.fillText('IR', x(1900), 12)
    g.fillText('VIS', x(560), 12)
    g.fillText('UV', x(345), 12)
    line(
      g,
      ink,
      [
        [18, h - 25],
        [w - 18, h - 25],
      ],
      0.4,
    )
    line(
      g,
      accent,
      grid.map((n, i) => [x(n), y(series.values[i])]),
      1.6,
    )
    const value = series.values[state.nm - 300]
    line(
      g,
      '#e5803c',
      [
        [x(state.nm), 17],
        [x(state.nm), h - 24],
      ],
      1.4,
    )
    g.fillStyle = '#e5803c'
    g.beginPath()
    g.arc(x(state.nm), y(value), 3.8, 0, Math.PI * 2)
    g.fill()
    $('nm').value = state.nm
    $('mono').checked = state.mono
    $('lambdaRead').textContent = state.nm + ' nm · ' + fmt(1239.842 / state.nm) + ' eV'
    $('bandNote').textContent =
      series.quantity + ' · ' + fmt((100 * value) / peak) + '% of band peak. Square-root display.'
  }
  window.addEventListener('themechange', draw)
  window.addEventListener('resize', draw)
  return (p, data) => {
    state = p
    series = data
    draw()
  }
}
