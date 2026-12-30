import { link } from './coupling.js'
import { $, button, fmt } from '../../atlas/ui.js'
import { initial, start, end } from './encounter.js'
import { galaxy } from './galaxy.js'
import { generate } from './model.js'

const grazing = { ...initial, peri: 21, ratio: 0.68, incline: 19, epoch: 135 }
const scenarios = {
  'Close pass': initial,
  Grazing: grazing,
  'Counter-rotating': { ...grazing, incline: 180 - grazing.incline },
  Plunge: { ...initial, peri: 2, passSpeed: 1.12, ratio: 0.31, incline: 83, epoch: 82 },
}
const fields = {
  epoch: ['Time from closest approach', start, end, 1, ' Myr'],
  gravity: ['Mutual gravity', 0, 1, 0.01, '×'],
  ratio: ['Companion / primary mass', 0.1, 1, 0.01, '×'],
  peri: ['Closest approach', 0, 32, 0.5, ' kpc'],
  passSpeed: ['Pass speed / escape speed', 0.85, 1.55, 0.01, '×'],
  incline: ['Companion tilt', 0, 180, 1, '°'],
}
export function validatePassage(p) {
  for (const [key, [, min, max]] of Object.entries(fields)) {
    if (!Number.isFinite(p[key]) || p[key] < min || p[key] > max) throw Error()
  }
}

// Keep one orbit and two tracer states while the observer changes time.
// Camera controls and layer selection are independent of orbital dynamics.
let key, sample
export function frame(p) {
  return link(snapshot(p), p)
}
function snapshot(p) {
  if (p.id !== 'pair') {
    sample = null
    return generate(p)
  }
  const signature = [
    p.count,
    p.seed,
    p.spread,
    p.structure,
    p.detail,
    p.arms,
    p.bulge,
    p.formation,
    p.warp,
    p.gravity,
    p.ratio,
    p.peri,
    p.passSpeed,
    p.incline,
    p.bend,
    p.reach,
  ].join('/')
  if (sample && key === signature) return sample(p.epoch)
  key = signature
  return galaxy(p, (fn) => {
    sample = fn
  })
}
const controls = {}
let playing = null,
  animation,
  queued
function pause() {
  playing = null
  cancelAnimationFrame(animation)
  $('playPass').textContent = 'Play encounter'
}
export function initPassage(settings, refresh) {
  const change = (edits) => {
    pause()
    queued = null
    Object.assign(settings(), edits)
    refresh()
  }
  for (const [label, values] of Object.entries(scenarios)) {
    $('encounterCases').append(button(label, () => change(values)))
  }
  for (const [k, [title, min, max, step]] of Object.entries(fields)) {
    const label = document.createElement('label'),
      input = document.createElement('input'),
      out = document.createElement('output')
    label.className = 'control'
    Object.assign(input, { type: 'range', min, max, step, id: k })
    label.append(out, title, input)
    $(k === 'epoch' ? 'encounterTime' : 'encounterControls').append(label)
    controls[k] = { input, out }
    input.oninput = () => {
      pause()
      const p = settings()
      // Keep the visible field and its recipe in sync between frames.
      if (queued?.target !== p) {
        queued = { target: p, edits: {} }
        requestAnimationFrame(() => {
          if (queued?.target !== p) return
          const { edits } = queued
          queued = null
          if (settings() === p) change(edits)
        })
      }
      queued.edits[k] = +input.value
    }
  }
  $('periNow').onclick = () => change({ epoch: 0 })
  $('playPass').onclick = () => {
    if (playing) return pause()
    const p = (playing = settings())
    if (p.epoch >= end) {
      p.epoch = start
      refresh()
    }
    $('playPass').textContent = 'Pause'
    let last = performance.now()
    function tick(now) {
      if (p !== settings() || p !== playing) return pause()
      if (now - last >= 30) {
        p.epoch = Math.min(end, p.epoch + Math.min(5, Math.max(1, Math.round((now - last) / 24))))
        last = now
        refresh()
        if (p.epoch === end) return pause()
      }
      animation = requestAnimationFrame(tick)
    }
    animation = requestAnimationFrame(tick)
  }
}
export function showPassage(field, p) {
  const stats = field.passage
  if (playing && playing !== p) pause()
  $('passage').hidden = $('encounter').hidden = !stats
  if (!stats) return
  for (const [k, { input, out }] of Object.entries(controls)) {
    input.value = p[k]
    out.textContent = (k === 'epoch' && p.epoch > 0 ? '+' : '') + fmt(p[k]) + fields[k][4]
  }
  const [a, b] = stats.outerBeyond125.map((x) => Math.round(100 * x) + '%')
  $('distanceRead').textContent = fmt(stats.separationKpc) + ' kpc apart'
  $('speedRead').textContent =
    'Closest approach at ' +
    fmt(stats.passSpeedKms) +
    ' km/s. ' +
    (!p.peri
      ? 'The orbit is radial.'
      : p.incline > 90
        ? 'The companion spins against the orbit.'
        : p.incline < 90
          ? 'The companion spins with the orbit.'
          : 'The companion disk is polar.')
  $('tidalRead').textContent = 'Outer tracers beyond 1.25 disk radii · Primary ' + a + ' · Companion ' + b
}
