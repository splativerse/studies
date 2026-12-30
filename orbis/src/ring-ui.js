import { $, fmt, facts } from '../../atlas/ui.js'
import { random } from '../../atlas/paint.js'
import { layers } from './interior.js'
import { disk } from './rings.js'
import { request } from './draw.js'
const controls = {
  amount: ['Source mass / planet', -9, -2, 0.1, -4, ''],
  grain: ['Debris density', 0.5, 5, 0.1, 2.5, ' g/cm³'],
  pass: ['Closest approach', 0.9, 5, 0.01, 1.6, ' R'],
  bound: ['Placed in inner disk', 0, 100, 1, 15, '%'],
  time: ['Time after event', 0, 5000, 5, 50, ' Myr'],
  life: ['Decay time', 0, 4, 0.01, 3, ' Myr'],
}
const inputs = {}
let source = 'impact'
function read() {
  const q = { source }
  for (const [k, { input, out }] of Object.entries(inputs)) {
    q[k] = +input.value
    const v = ['amount', 'life'].includes(k) ? 10 ** q[k] : q[k]
    out.textContent = fmt(v) + controls[k][5]
  }
  return q
}
export function validateDisk(q) {
  if (!['impact', 'tides'].includes(q.source)) throw Error()
  for (const [k, [, min, max]] of Object.entries(controls))
    if (!Number.isFinite(q[k]) || q[k] < min || q[k] > max) throw Error()
}
export function rings(field) {
  let item, seed, result, prev, rendered
  for (const [k, [label, min, max, step, value]] of Object.entries(controls)) {
    const el = document.createElement('label'),
      input = document.createElement('input'),
      out = document.createElement('output')
    el.className = 'control'
    Object.assign(input, { id: 'ring-' + k, type: 'range', min, max, step, value })
    input.oninput = render
    el.append(out, label, input)
    $('ringControls').append(el)
    inputs[k] = { input, out, el }
  }
  for (const k of ['impact', 'tides'])
    $('disk-' + k).onclick = () => {
      source = k
      render()
    }
  function render() {
    const q = read()
    const ejecta = source === 'impact' && item.impact
    inputs.amount.el.hidden = !!ejecta
    inputs.pass.el.hidden = source !== 'tides'
    for (const k of ['impact', 'tides']) $('disk-' + k).setAttribute('aria-pressed', source === k)
    const density =
      item.body.mass / layers(item, +$('metal').value).reduce((v, row) => v + row.mass / row.density, 0)
    const amount = ejecta ? item.impact.ejecta : item.body.mass * 10 ** q.amount
    const state = [seed, density, amount, !!ejecta, JSON.stringify(q)].join('/')
    const key = JSON.stringify([
      seed,
      item.shell.kind,
      item.shell.ratio >= 1,
      item.p.ice,
      item.inventory,
      item.body.family,
      Math.round(8 * Math.log10(item.body.mass + 1)),
      item.body.temp,
      item.body.fraction >= 0.7,
      Math.round((item.shell.heat || 0) / 50),
    ])
    if (prev !== key) {
      request($('ringBody'), 340, item, seed)
      prev = key
    }
    if (rendered === state) {
      field({ item, seed, disk: { ...q, result } })
      return
    }
    rendered = state
    result = disk({ ...q, amount, density, life: 10 ** q.life })
    field({ item, seed, disk: { ...q, result } })
    const { limit, initial, mass, reason } = result
    facts('diskFacts', {
      'Fluid Roche limit': fmt(limit) + ' R',
      'Source material': fmt(amount) + ' M⊕',
      'Initial disk': fmt(initial) + ' M⊕',
      'Remaining ring': fmt(mass) + ' M⊕',
    })
    $('diskNote').textContent =
      (reason ? reason + '. ' : '') +
      (source === 'tides'
        ? 'A passing body must disrupt and leave material in orbit. '
        : ejecta
          ? 'This disk draws from the silicate ejecta above. '
          : 'Assume an external collision between satellites. ') +
      'R is the radius of the selected world. The outer guide marks the fluid Roche limit.'
    const radius = 430 / Math.max(1.65, limit)
    const size = (radius * 2) / 0.96
    $('ringBody').style.width = (100 * size) / 960 + '%'
    // One transparent canvas per half keeps the back of the disk behind the planet.
    for (const [i, id] of ['bands', 'nearBands'].entries()) {
      const rng = random(seed)
      const g = $(id).getContext('2d')
      g.clearRect(0, 0, 960, 620)
      g.save()
      g.translate(480, 310)
      g.rotate(-0.19)
      g.scale(1, 0.39)
      const arc = (r, color, w) => {
        g.strokeStyle = color
        g.lineWidth = w
        g.beginPath()
        g.arc(0, 0, r, (i - 1) * Math.PI, i * Math.PI)
        g.stroke()
      }
      if (mass && limit > 1.1) {
        const depth = Math.min(1, Math.sqrt((mass / item.body.mass) * 1e7))
        for (let j = 0; j < 320; j++) {
          const t = (j + 0.5) / 320
          const r = radius * (1.1 + t * (limit - 1.1))
          const gap = Math.abs(t - 0.64) < 0.023 || Math.abs(t - 0.81) < 0.009
          g.globalAlpha = depth * (gap ? 0.035 : 0.36 + 0.44 * rng() + 0.16 * Math.sin(91 * t))
          arc(r, q.grain < 2 ? '#c6eeff' : '#f7cf9e', Math.max(0.3, (radius * (limit - 1.1)) / 290))
        }
      }
      g.setLineDash([7, 7])
      g.globalAlpha = 0.55
      arc(limit * radius, '#c1dcd9', 1.8)
      g.restore()
    }
  }
  return {
    update: (world, key) => {
      item = world
      seed = key
      render()
    },
    save: () => ({ ...read(), result }),
    load: (q) => {
      source = q?.source ?? 'impact'
      for (const [k, { input }] of Object.entries(inputs)) input.value = q?.[k] ?? controls[k][4]
    },
  }
}
