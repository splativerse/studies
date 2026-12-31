import { $, fmt, facts, button } from '../../atlas/ui.js'
import { blank, choices, jupiterMass, silicates, specimen, validateWorld } from './classification.js'
import { classGrid } from './class-grid.js'
import { climates } from './climate.js'
import { request as draw } from './draw.js'

const examples = {
  ...climates,
  'Heated moon': {
    mass: 0.015,
    temp: 140,
    equilibrium: 100,
    metal: 20,
    water: 0,
    pressure: 1e-10,
    coverage: 0,
    depth: 0,
    heating: 'Internally heated',
  },
  'Carbon crust': {
    mass: 3,
    temp: 1100,
    metal: 28,
    carbon: 42,
    water: 0,
    pressure: 6,
    coverage: 0,
    depth: 0,
  },
  'Methane lakes': {
    mass: 0.023,
    temp: 94,
    metal: 14,
    water: 45,
    carbon: 2,
    pressure: 1.5,
    coverage: 2,
    liquid: 'Methane',
    atmosphere: 'N₂',
    depth: 0.3,
  },
  'Open ocean': { mass: 1.6, water: 2, coverage: 100, depth: 32 },
  'Ice below': { mass: 3, metal: 15, water: 55, coverage: 100, depth: 220, floor: 'VII', temp: 310 },
  'Frozen moon': {
    surfaceIce: 'Water ice',
    mass: 0.0000062,
    metal: 10,
    water: 60,
    shape: 'Round',
    pressure: 0,
    coverage: 0,
    depth: 0,
    temp: 78,
  },
  'Steam veil': {
    mass: 3,
    metal: 15,
    water: 55,
    phase: 'Supercritical',
    pressure: null,
    coverage: 0,
    depth: 0,
    temp: 750,
  },
  'Ice giant': {
    mass: 17,
    metal: 10,
    gas: 14,
    water: 40,
    other: 19,
    phase: 'Supercritical',
    pressure: null,
    coverage: 0,
    depth: 0,
    temp: 72,
  },
  'Gas giant': {
    mass: 318,
    metal: 2,
    gas: 89,
    water: 6,
    phase: 'Supercritical',
    pressure: null,
    coverage: 0,
    depth: 0,
    temp: 190,
  },
}
const ingredients = [
  ['metal', 'Metals', '#eda74e'],
  ['carbon', 'Carbon compounds', '#9884ae'],
  ['water', 'Water', '#349bc5'],
  ['other', 'Other volatiles', '#59bda2'],
  ['gas', 'Hydrogen + helium', '#6180de'],
  ['rock', 'Silicates', '#d67351'],
]

export function classEditor(change) {
  const inputs = {}
  const swatches = []
  let current,
    ratio = 1
  const add = (group, k, label, color) => {
    const row = document.createElement('label')
    row.textContent = label
    const el = document.createElement(k === 'rock' ? 'output' : choices[k] ? 'select' : 'input')
    if (choices[k]) for (const value of choices[k]) el.add(new Option(value))
    else if (k !== 'rock') {
      Object.assign(el, { type: 'number', min: 0, step: 'any' })
      if (['pressure', 'temp', 'equilibrium'].includes(k)) el.placeholder = 'Unknown'
    }
    el.id = 'planet-' + k
    if (color) {
      const dot = document.createElement('i')
      dot.style.background = color
      row.prepend(dot)
      const segment = document.createElement('span')
      segment.style.background = color
      $('budget').append(segment)
      swatches.push([k, segment])
    }
    row.append(el)
    $(group).append(row)
    inputs[k] = el
    el.oninput = () => {
      if (k === 'rock') return
      const q = {}
      for (const key of Object.keys(blank)) {
        const field = inputs[key]
        q[key] = choices[key]
          ? field.value
          : ['pressure', 'temp', 'equilibrium'].includes(key) &&
              field.value === '' &&
              !field.validity.badInput
            ? null
            : field.valueAsNumber
      }
      q.mass = q.mass === current.mass / ratio ? current.mass : q.mass * ratio
      try {
        current = validateWorld(q)
      } catch (e) {
        return error(e.message)
      }
      error('')
      change(current)
    }
  }
  const error = (message) => {
    $('classError').textContent = message
    $('generateCases').disabled = $('save').disabled = $('massUnit').disabled = !!message
  }
  add('worldSize', 'mass', 'Mass')
  add('worldSize', 'temp', 'Surface / reference · K')
  add('worldSize', 'equilibrium', 'Equilibrium · K')
  add('worldSize', 'heating', 'Heating regime')
  add('worldSize', 'atmosphere', 'Dominant gas')
  add('worldSize', 'pressure', 'Surface pressure · bar')
  add('worldPhase', 'shape', 'Shape')
  for (const args of ingredients) add('worldBudget', ...args)
  add('worldPhase', 'phase', 'Water phase')
  add('worldSurface', 'surfaceIce', 'Exposed ice')
  add('worldSurface', 'coverage', 'Liquid cover · %')
  add('worldSurface', 'liquid', 'Surface liquid')
  add('worldSurface', 'depth', 'Mean depth · km')
  add('worldSurface', 'floor', 'Ice at ocean floor')
  $('massUnit').onchange = () => {
    ratio = $('massUnit').value === 'Jupiter' ? jupiterMass : 1
    fill(current)
  }
  function fill(q) {
    current = q
    for (const k of Object.keys(q)) inputs[k].value = k === 'mass' ? q.mass / ratio : (q[k] ?? '')
    error('')
  }
  function edit(q) {
    fill(q)
    change(current)
  }
  const cards = Object.entries(examples).map(([name, props]) => {
    const item = specimen({ ...blank, ...props })
    const b = button(name, () => edit(item.inventory))
    b.title = item.taxonomy.name
    const canvas = document.createElement('canvas')
    b.prepend(canvas)
    $('examples').append(b)
    return { b, canvas, item }
  })
  const grid = classGrid(
    cards.map((c) => c.item),
    edit,
  )
  function refresh(item, seed) {
    const { inventory: q, taxonomy: t } = item
    grid(item, seed)
    for (const card of cards) {
      if (card.seed !== seed) draw(card.canvas, 128, card.item, seed)
      card.seed = seed
      card.b.setAttribute(
        'aria-pressed',
        Object.keys(q).every((k) => q[k] === card.item.inventory[k]),
      )
    }
    const rock = silicates(q)
    inputs.rock.value = fmt(rock) + '%'
    for (const [key, segment] of swatches) {
      const value = key === 'rock' ? rock : q[key]
      segment.style.width = value + '%'
      segment.title = key + ' · ' + fmt(value) + '%'
    }
    inputs.phase.disabled = !q.water
    inputs.pressure.disabled = t.hidden
    inputs.atmosphere.disabled = t.pressure === 'Airless'
    // Keep requested coverage editable even on excluded rows.
    inputs.depth.disabled = inputs.liquid.disabled = !q.coverage
    inputs.floor.disabled =
      !t.wet || q.coverage !== 100 || q.liquid !== 'Water' || !q.water || q.phase !== 'Condensed'
    inputs.shape.disabled = t.hidden
    $('surfaceHelp').textContent =
      t.regime === 'Volatile ice'
        ? 'Bright plains mark solid deposits in low terrain. Trace gas can coexist with exposed frost. The model does not predict its seasonal migration.'
        : t.hidden
          ? 'A deep envelope hides the surface. Set liquid cover to zero to remove an exposed liquid request.'
          : q.pressure === null
            ? 'Enter a pressure to describe the surface. A blank pressure keeps it unknown.'
            : q.pressure < 1e-9
              ? 'Below one nanobar the airless label overrides liquid settings.'
              : t.wet && q.liquid === 'Water' && (!q.water || q.phase !== 'Condensed')
                ? 'Check the water budget. The surface has liquid water but the interior lists no condensed water.'
                : 'Lakes cover less than 10%. Seas extend from 10% to just below 100%. A global water ocean at least 200 km deep with ice VI or VII at its base earns its own class.'
    $('designation').textContent = t.name
    $('climateNote').textContent =
      (t.basis === 'Equilibrium'
        ? 'Using equilibrium as a proxy. Enter a surface or reference temperature to override it.'
        : t.delta === null
          ? 'Enter equilibrium temperature to compare it with the ' + t.basis.toLowerCase() + ' temperature.'
          : 'Equilibrium ' +
            fmt(q.equilibrium) +
            ' K → ' +
            t.basis.toLowerCase() +
            ' ' +
            fmt(q.temp) +
            ' K · ' +
            (t.delta > 0 ? '+' : '') +
            fmt(t.delta) +
            ' K.') + ' Heating is a scenario choice.'
    $('caseCheck').dataset.status = t.check.status
    $('caseCheck').textContent =
      t.check.status + ' · ' + (t.check.reasons.join(' ') || 'No conflict in the checks applied.')

    $('location').textContent = 'Editable specimen'
    const noun =
      t.composition === 'Volatile envelope'
        ? 'Neptunian world'
        : t.composition === 'H/He-rich'
          ? 'gas giant'
          : t.composition.toLowerCase() + ' world'
    $('family').textContent =
      t.thermal +
      ' ' +
      (t.regime === 'Volatile ice' ? 'volatile-ice world' : noun) +
      (q.temp === null ? ' (equilibrium)' : '')
    $('shell').textContent = (t.mass ? t.mass.name + ' class' : 'Irregular body') + ' · ' + t.regime
    const range = t.mass
    facts('facts', {
      'Bulk class': t.composition,
      'Mass class': range?.name ?? 'Irregular',
      [t.hidden ? 'Reference temp.' : 'Surface temp.']: q.temp === null ? 'Unknown' : fmt(q.temp) + ' K',
      Equilibrium: q.equilibrium === null ? 'Unknown' : fmt(q.equilibrium) + ' K',
      Atmosphere: t.air,
      Heating: t.heating,
      'Surface or gas': t.regime,
      'Liquid exposure': t.surface === 'Dry' ? 'None' : t.surface,
      ...(t.ice === 'Unspecified' ? {} : { 'Exposed ice': t.ice }),
      'Total mass': fmt(q.mass) + ' M⊕',
      'H/He share': fmt(q.gas) + '%',
    })
    $('caption').textContent =
      (range
        ? 'The ' +
          range.name +
          ' mass class starts at ' +
          range.lower +
          ' ' +
          range.unit +
          (range.upper === null ? '.' : ' and ends below ' + range.upper + ' ' + range.unit + '.')
        : 'Irregular bodies skip the planetary mass scale.') +
      (t.overlap.length ? ' Also meets the ' + t.overlap.join(' and ') + ' threshold.' : '')
    $('history').hidden = true
    const liquid = {
      Water: 'water',
      Hydrocarbons: 'hydrocarbons',
      Methane: 'methane',
      Ammonia: 'ammonia',
      Other: 'another liquid',
    }[q.liquid]
    $('geo').textContent =
      t.regime === 'Volatile ice'
        ? 'This portrait uses pale ' +
          t.ice.toLowerCase() +
          ' in basins and darker, rougher uplands. Its bulk composition is illustrative.'
        : t.wet
          ? fmt(q.coverage) +
            '% of the surface is covered by ' +
            liquid +
            (t.surface === 'Ice-floored ocean' ? ' above ice ' + q.floor : '') +
            '. The shoreline follows seeded terrain.'
          : t.hidden
            ? 'The portrait shows cloud bands. Surface liquids remain unclassified.'
            : 'The portrait shows the underlying terrain. The atmosphere and liquid coverage are independent inputs.'
    $('explain').textContent =
      'All shares refer to total mass. ' +
      (range?.family === 'Neptune'
        ? 'A volatile envelope puts this world on the Neptune mass scale.'
        : range?.family === 'Jupiter'
          ? 'More than 25% hydrogen and helium puts this world on the Jupiter scale.'
          : 'Solid worlds share the Earth mass scale.') +
      ' The small code above the portrait uses the older growth model.'
  }
  return { fill, refresh, clear: () => error('') }
}
