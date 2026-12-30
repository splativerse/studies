import { continuum, grid } from '../../atlas/spectral.js'
import { $, button, fmt, save } from '../../atlas/ui.js'
import { stellar, rootKernel, resolve } from './stars.js'
import { catalog } from './model.js'

export function resolver() {
  let p, field, sample, plots
  const canvas = $('stellarPatch')
  const ctx = canvas.getContext('2d')
  const set = (node, values, value) => {
    $(node).replaceChildren(...values.map(([k, label]) => new Option(label, k)))
    $(node).value = value
  }
  const range = (n) => Array.from({ length: n }, (_, i) => [i, i + 1])
  set('starId', range(256), 0)
  for (let i = 0; i < 8; i++)
    $('branches').append(
      button('↳ ' + (i + 1), () => {
        if (p.path.length < 3) {
          p.path += i
          refresh()
        }
      }),
    )
  $('up').onclick = () => {
    p.path = p.path.slice(0, -1)
    refresh()
  }
  $('stellarGroup').onchange = () => {
    p.group = $('stellarGroup').value
    p.slot = 0
    p.path = ''
    refresh()
  }
  $('slot').onchange = () => {
    p.slot = +$('slot').value
    p.path = ''
    refresh()
  }
  $('starId').onchange = () => {
    p.star = +$('starId').value
    paint()
  }
  $('resolve').ontoggle = () => {
    if (p) {
      p.resolve = $('resolve').open
      refresh()
    }
  }
  $('sample').onclick = () =>
    save('stars-' + p.seed + '.json', {
      version: 1,
      settings: p,
      units: 'pc from galaxy center',
      selected: +$('starId').value,
      selectedContinuum: {
        unit: 'relative B_lambda, peak in band = 1',
        samples: grid.map((n) => [n, continuum(n, sample.stars[p.star].temperatureK)]),
      },
      ...sample,
    })
  canvas.onclick = (e) => {
    const x = (e.offsetX * canvas.width) / canvas.clientWidth,
      y = (e.offsetY * canvas.height) / canvas.clientHeight
    const d = plots.map(([a, b]) => (a - x) ** 2 + (b - y) ** 2)
    $('starId').value = p.star = d.indexOf(Math.min(...d))
    paint()
  }
  function refresh() {
    $('finder').hidden = true
    if (!field.populations || !p.resolve) return
    $('starId').value = p.star
    const groups = field.populations.filter((r) => stellar.includes(r.key))
    const group = groups.find((r) => r.key === p.group) ?? groups[0]
    p.group = group.key
    set(
      'stellarGroup',
      groups.map((r) => [r.key, r.label]),
      p.group,
    )
    const count = Math.min(group.count, 32)
    p.slot = Math.min(count - 1, p.slot)
    set('slot', range(count), p.slot)
    $('up').disabled = !p.path
    for (const b of $('branches').children) b.disabled = p.path.length >= 3
    sample = resolve(rootKernel(field, p, p.group, p.slot, catalog[p.id][1]), p.path)
    paint()
    project(p)
  }
  function paint() {
    const node = sample.ancestry.at(-1)
    const extent = Math.max(...node.basis.map((r) => Math.hypot(...r))) * 7
    $('address').textContent =
      'Branch ' +
      (p.path
        .split('')
        .map((i) => +i + 1)
        .join(' / ') || 'root') +
      ' · ' +
      fmt(extent) +
      ' pc high · ' +
      fmt(node.weight * 100) +
      '% of parent kernel weight'
    const { center } = node
    const scale = canvas.height / extent
    ctx.clearRect(0, 0, 1000, 400)
    plots = sample.stars.map((star) => {
      const x = 500 + (star.xyzPc[0] - center[0]) * scale,
        y = 200 + (star.xyzPc[2] - center[2]) * scale
      const r = 1.1 + 1.4 * Math.log10(1 + star.luminositySolar * 12)
      if (p.mono) ctx.globalAlpha = continuum(p.nm, star.temperatureK) ** 0.5
      const tint = p.mono
        ? '255,255,255'
        : star.temperatureK > 7000
          ? '150,196,255'
          : star.temperatureK > 5000
            ? '255,244,217'
            : '255,162,106'
      const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 3)
      glow.addColorStop(0, '#fff')
      glow.addColorStop(0.23, 'rgba(' + tint + ',.8)')
      glow.addColorStop(1, 'rgba(' + tint + ',0)')
      ctx.fillStyle = glow
      ctx.fillRect(x - r * 3, y - r * 3, r * 6, r * 6)
      return [x, y]
    })
    ctx.globalAlpha = 1
    const index = +$('starId').value,
      star = sample.stars[index]
    ctx.strokeStyle = '#7ffadc'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(...plots[index], 14, 0, 2 * Math.PI)
    ctx.stroke()
    $('stellarInfo').textContent =
      star.type +
      ' · ' +
      star.temperatureK +
      ' K · ' +
      fmt(star.massSolar) +
      ' M☉ · ' +
      fmt(star.luminositySolar) +
      ' L☉ · ' +
      p.nm +
      ' nm · ' +
      fmt(continuum(p.nm, star.temperatureK) * 100) +
      '% of band peak'
  }
  function project(q) {
    if (!q.resolve || !sample || !field.populations) return
    const [x, y, z] = sample.ancestry.at(-1).center.map((v) => v / (catalog[q.id][1] * 500))
    const a = Math.cos(q.yaw),
      b = Math.sin(q.yaw),
      c = Math.cos(q.pitch),
      d = Math.sin(q.pitch)
    const el = $('view'),
      size = Math.min(el.clientWidth, el.clientHeight) * 0.49 * q.zoom
    const marker = $('finder')
    marker.hidden = q.slice < 1.99 && Math.abs(-b * c * x + d * y + a * c * z) > q.slice
    marker.style.left = el.clientWidth / 2 + size * (x * a + z * b) + 'px'
    marker.style.top = el.clientHeight / 2 + size * (-x * b * d - y * c + z * a * d) + 'px'
  }
  return {
    project,
    bind(f, q) {
      field = f
      p = q
      $('resolve').hidden = !field.populations
      $('resolve').open = !!p.resolve
      refresh()
    },
  }
}
