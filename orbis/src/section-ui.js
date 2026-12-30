import { section } from '../../atlas/section.js'
import { $, fmt, button } from '../../atlas/ui.js'
import { materials, layers } from './interior.js'

export function interior(update) {
  let enabled = location.hash === '#cutaway'
  let focus = '',
    rows = []
  const show = (active) => {
    enabled = active
    $('inspect').toggleAttribute('data-cut', enabled)
    $('cutaway').setAttribute('aria-pressed', enabled)
    $('exterior').setAttribute('aria-pressed', !enabled)
    $('interior').hidden = !enabled
    $('portrait').setAttribute(
      'aria-label',
      enabled ? 'Central cutaway. Select a layer below to inspect it.' : 'Selected body, drag to rotate',
    )
  }
  show(enabled)
  $('cutaway').onclick = () => {
    show(true)
    update()
  }
  $('exterior').onclick = () => {
    show(false)
    update()
  }
  $('interiorNotes').onclick = () => {
    $('notes').showModal()
    $('cutNotes').scrollIntoView()
  }
  $('opening').oninput = () => update()
  const choose = (id) => {
    focus = focus === id ? '' : id
    update()
  }
  const buttons = new Map()
  for (const [id, [name, , color]] of Object.entries(materials)) {
    const b = button('', () => choose(id))
    b.className = 'layer'
    b.innerHTML =
      '<span><i style="background:' + color + '"></i>' + name + '</span><span></span><span></span>'
    buttons.set(id, b)
    $('layers').append(b)
  }
  const percent = (v) =>
    v > 0 && v < 0.0001 ? '<0.01%' : v < 1 && v >= 0.9995 ? '>99.9%' : fmt(v * 100) + '%'
  function refresh(item) {
    if (!enabled) return null
    const opening = +$('opening').value
    const metal = +$('metal').value
    rows = layers(item, metal)
    $('openingRead').textContent = opening + '°'
    $('metalRead').textContent = metal + '%'
    $('metalControl').hidden = !!item.inventory || !!item.impact || rows[0].id === 'mixed'
    const selected = rows.find((row) => row.id === focus)
    if (!selected) focus = ''
    for (const [id, b] of buttons) {
      const row = rows.find((row) => row.id === id)
      b.hidden = !row
      b.setAttribute('aria-pressed', focus === id)
      if (!row) continue
      b.style.order = rows.indexOf(row)
      b.children[1].textContent = percent(row.mass / item.body.mass)
      b.children[2].textContent = percent(row.outer)
    }
    $('layerNote').textContent = selected
      ? fmt(selected.mass) + ' M⊕ · ' + selected.density + ' g/cm³. ' + materials[focus][3]
      : 'Select a layer to isolate it and inspect its mass.'
    return { rows, opening, focus }
  }
  let start
  $('portrait').addEventListener('pointerdown', (e) => {
    start = [e.clientX, e.clientY]
  })
  $('portrait').addEventListener('click', (e) => {
    if (!enabled || !start || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 4) return
    const rect = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - rect.left) / rect.width - 0.5) / 0.48
    const y = ((e.clientY - rect.top) / rect.height - 0.5) / 0.48
    const point = section(+$('opening').value)(x, y)
    if (
      point &&
      $('portrait')
        .getContext('2d')
        .getImageData(
          (x * 0.48 + 0.5) * e.currentTarget.width,
          (y * 0.48 + 0.5) * e.currentTarget.height,
          1,
          1,
        ).data[3] > 0
    )
      choose(rows.find((row) => row.outer >= point.r).id)
    else if (focus) choose(focus)
  })
  function load(data = { enabled: false, opening: 100, metal: 32, focus: '' }) {
    if (
      !data ||
      typeof data.enabled !== 'boolean' ||
      !Number.isInteger(data.opening) ||
      data.opening < 30 ||
      data.opening > 180 ||
      !Number.isInteger(data.metal) ||
      data.metal < 0 ||
      data.metal > 70 ||
      typeof data.focus !== 'string' ||
      (data.focus !== '' && !Object.hasOwn(materials, data.focus))
    )
      throw Error()
    $('opening').value = data.opening
    $('metal').value = data.metal
    focus = data.focus
    show(data.enabled)
  }
  return {
    refresh,
    load,
    show,
    save: () => ({
      enabled,
      opening: +$('opening').value,
      metal: +$('metal').value,
      focus,
      layers: enabled ? rows : [],
    }),
  }
}
