import { cubePatch } from './cube-patch.js'
import { parameters } from './scenario.js'
import { tileSource } from '../../src/tiles.js'
import { sites as originalSites, plateSites, windowFor, review } from '../../src/review.js'
import { paint } from '../../src/relief.js'
const $ = (id) => document.getElementById(id)
const w = 512,
  h = 384
const baked = grids.map((s) => new Float32Array(Uint8Array.from(atob(s), (v) => v.charCodeAt(0)).buffer))
const canvases = [...document.querySelectorAll('canvas')]
const readings = document.querySelectorAll('output')
const params = parameters(stats)
$('planet').textContent = params.world + ' · Land seed ' + params.landSeed
const sites = ['plates', 'volcanic'].includes(params.geology) ? plateSites : originalSites
const original = tileSource(params)
const guided = tileSource(params, cubePatch(stats, baked.pop(), stats.cubeId, original.radiusM))
const channels = baked.pop()
function drawStreams(ctx) {
  const layer = document.createElement('canvas')
  layer.width = w + 1
  layer.height = h + 1
  const c = layer.getContext('2d')
  const im = c.createImageData(w + 1, h + 1)
  for (let i = 0; i < channels.length; i++) {
    const a = channels[i]
    if (a > 0) im.data.set([66, 224, 255, Math.min(255, 75 + a * 46)], 4 * i)
  }
  c.putImageData(im, 0, 0)
  ctx.drawImage(layer, -1, -1, 1026, 770)
}
let maps,
  variant,
  place = 'local'
const buttons = document.querySelectorAll('[data-site]')
for (const b of buttons)
  b.onclick = () => {
    place = b.dataset.site
    show(3)
  }
$('line').onchange = () => show(variant)
function show(k) {
  variant = k
  const hybrid = k === 3
  const flow = k === 4
  $('flow').hidden = !flow
  $('reference').textContent = flow ? 'Raw model elevation' : 'Original terrain'
  const seam = hybrid && place !== 'local' ? place === 'seam' : stats.target.fold === true
  $('places').hidden = !hybrid
  $('line').parentElement.hidden = !seam
  for (const b of buttons) b.setAttribute('aria-pressed', b.dataset.site === place)
  for (const [i, key] of ['locked', 'raw', 'guided', 'estuaries'].entries())
    $(key).setAttribute('aria-pressed', i + 1 === k)
  let name = stats.site,
    level = stats.level,
    widthKm = stats.widthKm
  if (hybrid) {
    name = place === 'local' ? stats.site : place
    level = place === 'local' ? stats.level : sites[name].level
    const view = windowFor(place === 'local' ? stats.target : sites[name], level)
    const a = review(original, view),
      b = review(guided, view)
    widthKm = Math.round(b.widthM / 1000)
    maps = [a.fine.data, b.fine.data]
    $('title').textContent = 'Six coarse faces + procedural detail'
    $('note').textContent =
      (seam ? 'The +Y and +X faces meet at the centre. ' : '') +
      'Maximum edge mismatch ' +
      b.edgeError +
      ' m. Maximum inherited height mismatch ' +
      b.parentError +
      ' m. The browser generates both grids from the same land seed.'
  } else if (flow) {
    const t = Number($('amount').value) / 100
    $('percent').textContent = $('amount').value + '%'
    maps = [baked[2], baked[2].map((v, i) => v + t * (baked[3][i] - v))]
    const changed = maps[1].reduce((n, v, i) => n + (v <= 0 !== maps[0][i] <= 0), 0)
    $('title').textContent = 'Drainage blend'
    $('note').textContent =
      changed.toLocaleString('en-US') +
      ' samples changed between land and sea. The full patch has ' +
      stats.mouths +
      ' potential outlets draining at least 2 km² each. The largest drains about ' +
      stats.maxCatchment.toLocaleString('en-US') +
      ' km².'
  } else {
    maps = [baked[0], baked[k]]
    const locked = k === 1
    $('title').textContent = locked ? 'Planet Assembly with learned relief' : 'Raw model elevation'
    const changed = locked ? stats.lockedChanges : stats.rawChanges
    $('note').textContent =
      changed.toLocaleString('en-US') +
      ' of ' +
      stats.vertices.toLocaleString('en-US') +
      ' samples switched between land and sea. ' +
      (locked
        ? 'Shared tile edges and inherited heights match exactly. The model supplies local relief above the original waterline.'
        : 'The model sets the waterline. Shared tile edges and inherited heights match exactly.')
  }
  $('region').textContent = name.toUpperCase() + '　·　' + widthKm + ' km wide　·　48 tiles at L' + level
  let low = 0,
    high = 0
  for (const m of hybrid ? maps : baked)
    for (const height of m) {
      low = Math.min(low, height)
      high = Math.max(high, height)
    }
  for (const [i, c] of canvases.entries()) {
    readings[i].textContent = ''
    paint(c.getContext('2d'), { w, h, data: maps[i] }, low, high)
    if (flow && i === 0 && $('channels').checked) drawStreams(c.getContext('2d'))
    if (seam && $('line').checked) {
      const ctx = c.getContext('2d')
      ctx.fillStyle = '#ffda87'
      ctx.fillRect(511, 0, 2, 768)
    }
  }
}
for (const c of canvases) {
  c.onpointerleave = () => {
    for (const panel of canvases) panel.nextElementSibling.hidden = true
  }
  c.onpointermove = (e) => {
    const box = c.getBoundingClientRect()
    for (const panel of canvases) {
      const marker = panel.nextElementSibling
      marker.hidden = false
      marker.style.left = (100 * (e.clientX - box.left)) / box.width + '%'
      marker.style.top = (100 * (e.clientY - box.top)) / box.height + '%'
    }
    const j =
      Math.round(((e.clientY - box.top) * h) / box.height) * (w + 1) +
      Math.round(((e.clientX - box.left) * w) / box.width)
    for (const [i, a] of readings.entries()) a.textContent = maps[i][j].toFixed(1) + ' m'
  }
}
$('estuaries').onclick = () => show(4)
$('channels').onchange = () => show(4)
$('amount').oninput = () => show(4)
$('guided').onclick = () => show(3)
$('raw').onclick = () => show(2)
$('locked').onclick = () => show(1)
show(4)
