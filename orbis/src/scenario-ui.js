import { $, button, fmt } from '../../atlas/ui.js'
import { scenarios, csv, requestLabel } from './scenarios.js'

export function scenarioTable(getWorld, select) {
  const columns = [
    ['Bulk class', ({ t }) => t.composition],
    ['Surface or envelope', ({ t }) => t.regime],
    ['Temperature', ({ t }) => t.thermal],
    ['Atmosphere', ({ t }) => t.air],
    ['Liquid request', ({ q }) => requestLabel(q)],
  ]
  const controls = columns.map(([title]) => {
    const filter = document.createElement('select')
    filter.setAttribute('aria-label', title)
    filter.onchange = filterRows
    $('filters').append(filter)
    return filter
  })
  const counts = ['All', 'Pass', 'Review', 'Excluded'].map((status) => {
    const b = button('', () => {
      active = status
      filterRows()
    })
    $('totals').append(b)
    return { b, status }
  })
  const pageSize = 12
  let rows,
    filtered,
    active = 'All',
    offset = 0
  function generate() {
    const fixed = { world: getWorld() }
    const held = []
    for (const k of ['body', 'thermal', 'air', 'surface']) {
      const box = $('hold-' + k)
      fixed[k] = box.checked
      if (box.checked) held.push(box.parentElement.textContent.trim().toLowerCase())
    }
    rows = scenarios(fixed)
    $('held').textContent = held.length
      ? 'Held from the last specimen snapshot · ' + held.join(' · ')
      : 'All reference combinations'
    columns.forEach(([title, value], i) => {
      controls[i].replaceChildren(new Option(title, ''))
      for (const choice of new Set(rows.map(value))) controls[i].add(new Option(choice, choice))
    })
    active = 'All'
    filterRows()
  }
  function filterRows() {
    const query = controls.map((c) => c.value)
    const match = rows.filter((r) => columns.every(([, value], i) => !query[i] || query[i] === value(r)))
    for (const { b, status } of counts) {
      const n = status === 'All' ? match.length : match.filter((r) => r.t.check.status === status).length
      b.textContent = status + ' · ' + n.toLocaleString()
      b.setAttribute('aria-pressed', status === active)
    }
    filtered = active === 'All' ? match : match.filter((r) => r.t.check.status === active)
    offset = 0
    display()
  }
  function display() {
    const end = Math.min(offset + pageSize, filtered.length)
    $('casePage').textContent = filtered.length
      ? offset + 1 + '–' + end + ' of ' + filtered.length
      : 'No matching cases'
    $('prevCases').disabled = !offset
    $('nextCases').disabled = end === filtered.length
    $('casesCSV').disabled = !filtered.length
    $('cases').replaceChildren()
    for (const { id, q, t } of filtered.slice(offset, end)) {
      const row = $('cases').insertRow()
      row.dataset.status = t.check.status
      const cell = (primary, secondary) => {
        const td = row.insertCell()
        td.dataset.label = ['Case', 'Bulk', 'Reference / eq. K', 'Air', 'Liquid request', 'Result'][
          td.cellIndex
        ]
        td.textContent = primary
        if (secondary) {
          const note = document.createElement('small')
          note.textContent = secondary
          td.append(note)
        }
        return td
      }
      const open = button('#' + id, () => select(q))
      open.title = 'Edit case ' + id + ' in Planet classes'
      cell('').append(open)
      cell(t.composition, fmt(q.mass) + ' M⊕')
      cell(
        (q.temp === null ? '—' : fmt(q.temp)) + ' / ' + (q.equilibrium === null ? '—' : fmt(q.equilibrium)),
        t.heating,
      )
      cell(
        t.pressure,
        t.hidden
          ? ''
          : q.pressure === null
            ? ''
            : fmt(q.pressure) + ' bar' + (t.gas === 'Unknown' || t.gas === 'None' ? '' : ' · ' + t.gas),
      )
      cell(requestLabel(q), t.ice === 'Unspecified' ? t.surface : t.ice)
      cell(t.check.status, t.check.reasons.join(' ') || 'No conflict in the checks applied.')
    }
  }
  $('prevCases').onclick = () => {
    offset -= pageSize
    display()
  }
  $('nextCases').onclick = () => {
    offset += pageSize
    display()
  }
  $('generateCases').onclick = generate
  $('casesCSV').onclick = () => {
    const a = document.createElement('a')
    a.download = 'orbis-what-if.csv'
    a.href = URL.createObjectURL(
      new Blob(['\ufeff', csv(filtered, +$('seed').value)], { type: 'text/csv;charset=utf-8' }),
    )
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  }
  return () => {
    if (!rows) generate()
  }
}
