import { $, button } from '../../atlas/ui.js'
import { bands, specimen } from './classification.js'
import { scenarios } from './scenarios.js'
import { request as draw } from './draw.js'

const rows = [
  'Bare ground',
  'Dry ground',
  'Lake basins',
  'Coastlands',
  'Ocean cover',
  'Ice crust',
  'Volatile ice',
  'Deep envelopes',
  'Hydrogen giants',
]

// Prefer the named specimens, then fill gaps with screened What if cases.
// An empty cell only means that this set lacks an example.
export function classGrid(references, edit) {
  const table = $('classGrid')
  const cells = []
  let seed, current
  function build() {
    const examples = new Map()
    const key = (r, b) => r + ' / ' + b
    for (const { inventory: q, taxonomy: t } of references) examples.set(key(t.regime, t.thermal), q)
    for (const { q, t } of scenarios()) {
      const k = key(t.regime, t.thermal)
      if (t.check.status === 'Pass' && !examples.has(k)) examples.set(k, q)
    }
    const heading = table.createTHead().insertRow()
    for (const text of ['Surface or gas', ...bands]) {
      const th = document.createElement('th')
      th.scope = 'col'
      th.textContent = text
      heading.append(th)
    }
    const body = table.createTBody()
    for (const regime of rows) {
      const row = body.insertRow()
      const label = document.createElement('th')
      label.scope = 'row'
      label.textContent = regime
      row.append(label)
      for (const thermal of bands) {
        const td = row.insertCell()
        const q = examples.get(key(regime, thermal))
        const cell = { regime, thermal, example: q && specimen(q) }
        cell.button = button('', () => edit(cell.item.inventory))
        cell.canvas = document.createElement('canvas')
        cell.button.append(cell.canvas)
        td.append(cell.button)
        cells.push(cell)
      }
    }
  }
  function refresh(item, textureSeed) {
    current = item
    seed = textureSeed
    if ($('gridPanel').hidden) return
    if (!cells.length) build()
    for (const cell of cells) {
      const selected = cell.regime === item.taxonomy.regime && cell.thermal === item.taxonomy.thermal
      const next = selected ? item : cell.example
      const b = cell.button
      b.hidden = !next
      b.setAttribute('aria-pressed', selected)
      if (next && (cell.item !== next || cell.seed !== seed)) {
        const t = next.taxonomy
        b.title = cell.regime + ' · ' + t.name + ' · ' + t.check.status
        b.setAttribute('aria-label', b.title)
        draw(cell.canvas, 104, next, seed)
      }
      cell.item = next
      cell.seed = seed
    }
  }
  function toggle(show) {
    $('gridPanel').hidden = !show
    $('examples').hidden = show
    $('gridToggle').setAttribute('aria-pressed', show)
    $('gridToggle').textContent = show ? 'Reference worlds' : 'Temperature grid'
    if (current) refresh(current, seed)
  }
  $('gridToggle').onclick = () => toggle($('gridPanel').hidden)
  toggle(location.hash === '#frost' || location.hash === '#grid')
  return refresh
}
