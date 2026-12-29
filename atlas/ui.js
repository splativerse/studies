export const $ = (id) => document.getElementById(id)
export const fmt = (x) =>
  x === 0
    ? '0'
    : Math.abs(x) < 0.001 || Math.abs(x) >= 1e5
      ? x.toExponential(1).replace('e+', 'e')
      : Number(x.toPrecision(3)).toLocaleString('en-US', { maximumSignificantDigits: 4 })
export function facts(id, values) {
  $(id).innerHTML = Object.entries(values)
    .map(([name, v]) => '<div><span>' + name + '</span><b>' + v + '</b></div>')
    .join('')
}
export function button(title, action) {
  const b = document.createElement('button')
  b.textContent = title
  b.onclick = action
  return b
}
export function save(filename, data) {
  const link = document.createElement('a')
  link.download = filename
  link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 2000)
}
export function setup(name, read, write, update) {
  $('guide').onclick = () => $('notes').showModal()
  $('save').onclick = () =>
    save(name + '-' + $('seed').value + '.json', { study: name, version: 1, ...read() })
  $('open').onclick = () => $('file').click()
  $('file').onchange = async (e) => {
    try {
      if (!e.target.files.length) return
      const data = JSON.parse(await e.target.files[0].text())
      if (data.study !== name || data.version !== 1 || !validSeed(data.seed)) throw Error()
      write(data)
      $('seed').value = data.seed
      update()
    } catch {
      alert('Choose a valid saved ' + name + ' study.')
    } finally {
      e.target.value = ''
    }
  }
  $('seed').onchange = () => {
    if (!validSeed(+$('seed').value) || !$('seed').value) $('seed').value = 1729
    update()
  }
  $('roll').onclick = () => {
    $('seed').value = crypto.getRandomValues(new Uint32Array(1))[0]
    update()
  }
}
const validSeed = (x) => Number.isInteger(x) && x >= 0 && x < 2 ** 32
export function graph(id, h) {
  const el = $(id),
    w = Math.floor(el.getBoundingClientRect().width)
  const scale = Math.min(2, devicePixelRatio)
  el.width = w * scale
  el.height = h * scale
  el.style.height = h + 'px'
  const ctx = el.getContext('2d')
  ctx.scale(scale, scale)
  ctx.font = '11px ui-monospace,monospace'
  ctx.lineCap = 'round'
  return { ctx, w, h }
}
export function line(ctx, color, points, width = 1) {
  ctx.beginPath()
  ctx.strokeStyle = color
  ctx.lineWidth = width
  for (const [x, y] of points) ctx.lineTo(x, y)
  ctx.stroke()
}
