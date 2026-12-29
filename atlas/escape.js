import track from './escape.json'
import { $, facts, fmt, graph, line, save } from './ui.js'

const { rows } = track
$('vplanet').innerHTML = `
  <div class="pair">
    <h2>How long does the hydrogen last?</h2>
    <button id="vplSave">Export reference run</button>
  </div>
  <p class="summary">This fixed <a href="${track.source}">VPLanet simulation</a> follows a planet of two Earth masses at 0.1 AU from a young solar-mass star. The controls above leave this run unchanged.</p>
  <canvas id="vplGraph" class="plot" aria-label="Stellar XUV flux and remaining hydrogen as fractions of their starting values over ten million years"></canvas>
  <label class="control"><output id="elapsed"></output>Time since start<input id="vplTime" type="range" min="0" max="${rows.length - 1}" value="20"></label>
  <div id="vplStats" class="facts"></div>
  <p class="summary">The first sample with no hydrogen envelope comes 6.4 Myr into this run. The initial radius reaches the Roche limit. This extreme starting condition and the escape model both affect the result.</p>`
function draw() {
  const ix = +$('vplTime').value
  const [time, luminosity, , flux, mass, hydrogen, radius] = rows[ix]
  $('elapsed').textContent = time.toFixed(1) + ' Myr'
  facts('vplStats', {
    'Stellar age': fmt(track.initialStarAgeMyr + time) + ' Myr',
    Luminosity: fmt(luminosity) + ' L☉',
    'Incident XUV': fmt(flux) + ' W/m²',
    'Hydrogen left': fmt(hydrogen) + ' M⊕',
    'Planet mass': mass.toFixed(4) + ' M⊕',
    'Planet radius': fmt(radius) + ' R⊕',
  })
  const { ctx: g, w } = graph('vplGraph', 192)
  const x = (i) => 40 + ((w - 62) * i) / (rows.length - 1)
  const y = (f) => 149 - 110 * f
  g.fillStyle = '#101c29'
  g.fillRect(0, 0, w, 192)
  g.fillStyle = '#cad4de'
  g.textAlign = 'right'
  for (const f of [0, 0.5, 1]) {
    line(g, '#385064', [
      [x(0), y(f)],
      [x(rows.length - 1), y(f)],
    ])
    g.fillText(f * 100 + '%', 35, y(f) + 4)
  }
  g.textAlign = 'center'
  for (let i = 0; i < rows.length; i += 20) g.fillText(rows[i][0], x(i), 166)
  g.fillText('Elapsed time (Myr)', w / 2, 184)
  g.textAlign = 'left'
  for (const [j, c, label, left] of [
    [3, '#ffbf72', 'XUV flux', 40],
    [5, '#73e7cd', 'Hydrogen mass', 125],
  ]) {
    g.fillStyle = c
    g.fillText(label, left, 21)
    line(
      g,
      c,
      rows.map((r, i) => [x(i), y(r[j] / rows[0][j])]),
      2,
    )
    g.beginPath()
    g.arc(x(ix), y(rows[ix][j] / rows[0][j]), 4, 0, Math.PI * 2)
    g.fill()
  }
  line(g, '#ffffffbb', [
    [x(ix), 32],
    [x(ix), 152],
  ])
}
$('vplTime').oninput = draw
$('vplGraph').onclick = (e) => {
  $('vplTime').value = Math.round(((rows.length - 1) * (e.offsetX - 40)) / (e.target.clientWidth - 62))
  draw()
}
$('vplSave').onclick = () => save('vplanet-mini-neptune.json', { ...track, selectedRow: +$('vplTime').value })
window.addEventListener('resize', draw)
draw()
