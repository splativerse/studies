import { normalize, allowed, air, gases, configure, proportions, planetFor } from './gases.js'
import { check, defaults, titan, giant, controlsFor } from './model.js'
import { bulk } from './bulk.js'

const $ = (id) => document.getElementById(id)
const presets = [
  ['Current atmosphere'],
  ['Earth-like air', air, 'CO2', {}],
  ['CO₂-rich air', { CO2: 95, N2: 4, Ar: 1 }, 'CO2', {}],
  ['Nitrogen & hydrogen', { N2: 84, H2: 15, He: 1 }, 'H2', {}],
  ['Methane sky · 94 K', { N2: 100 }, 'Ar', titan],
  ['Deep hydrogen deck', { H2: 86, He: 14 }, 'He', giant],
  ['H₂, He & methane', { H2: 80, He: 18, CH4: 2 }, 'CH4', giant],
]
export function mixer(get, apply) {
  let p, basis, parts, inputs, trial
  const modal = $('mixture')
  presets.forEach(([name], i) => $('gasPreset').add(new Option(name, i)))
  function inputsFor(container, fields, obj) {
    const node = $(container)
    node.replaceChildren()
    for (const [key, [name, min, max, step]] of Object.entries(fields)) {
      const row = document.createElement('label')
      const input = document.createElement('input')
      Object.assign(input, {
        type: 'number',
        id: 'gas-' + key,
        min,
        max,
        step,
        value: obj[key],
        required: true,
      })
      input.oninput = () => {
        obj[key] = input.valueAsNumber
        refresh()
      }
      row.append(name, input)
      node.append(row)
    }
  }
  function load(i) {
    const [name, ratios, gas, template] = presets[i]
    p = i ? { ...defaults, solar: 30, ...template } : { ...get().base }
    p.planet = { ...planetFor(p) }
    basis = $('basis').value = 'mole'
    parts = ratios
      ? { ...ratios }
      : Object.fromEntries(Object.entries(proportions(p)).map(([k, x]) => [k, +(100 * x).toPrecision(12)]))
    const keys = Object.keys(gases).filter((k) => allowed(p.liquid, k))
    $('variable').replaceChildren(...keys.map((k) => new Option(gases[k][0], k)))
    $('variable').value = gas ?? p.blend?.gas ?? (p.carrier ? 'He' : p.liquid === 'methane' ? 'Ar' : 'CO2')
    $('ingredients').replaceChildren()
    inputs = {}
    for (const k of keys) {
      const [name, formula, , , color] = gases[k]
      const row = document.createElement('label')
      row.className = 'gasRow'
      row.innerHTML =
        '<span><i style="background:' +
        color +
        '"></i>' +
        formula +
        '</span><input type="number" min="0" step="any" id="parts-' +
        k +
        '" aria-label="' +
        name +
        ' parts"><span></span><span></span>'
      row.title = name
      const input = row.querySelector('input')
      input.value = parts[k] ?? 0
      input.oninput = () => {
        parts[k] = input.value === '' ? 0 : input.valueAsNumber
        refresh()
      }
      inputs[k] = input
      $('ingredients').append(row)
    }
    const fields = controlsFor(p)
    const definitions = (keys) =>
      Object.fromEntries(
        keys.map((k) => {
          const f = fields[k]
          return [k, [f.label + ' (' + f.unit.trim() + ')', f.min, f.max, f.step]]
        }),
      )
    inputsFor('climate', definitions(['pressure', 'temp', 'gravity', 'rh', 'flux', 'albedo']), p)
    inputsFor(
      'radiation',
      {
        radiusKm: ['Radius (km)', 1, 1e6, 'any'],
        bond: ['Bond albedo (%)', 0, 100, 'any'],
        irradiance: ['Orbital flux (W/m²)', 0, 1e6, 'any'],
      },
      p.planet,
    )
    refresh()
  }
  function refresh() {
    $('gasError').textContent = ''
    $('gasBar').replaceChildren()
    $('gasReadout').replaceChildren()
    $('applyMix').disabled = true
    for (const input of Object.values(inputs)) {
      input.nextElementSibling.textContent = input.parentNode.lastChild.textContent = '—'
    }
    try {
      trial = configure(p, parts, $('variable').value, basis === 'mass')
      check(0, trial)
      const b = bulk(trial, get().layers)
      for (const [k, input] of Object.entries(inputs)) {
        const x = b.dryMoleFractions[k] || 0
        input.nextElementSibling.textContent = (x * 100).toFixed(3)
        input.parentNode.lastChild.textContent = ((x * 100 * gases[k][2]) / b.dryMolar).toFixed(3)
        const bar = document.createElement('div')
        bar.style.width = 100 * x + '%'
        bar.style.background = gases[k][4]
        bar.title = gases[k][0]
        $('gasBar').append(bar)
      }
      $('vaporNote').textContent =
        (p.liquid === 'methane' ? 'Methane' : 'Water') +
        ' vapor adds ' +
        (100 * b.vapor).toFixed(2) +
        ' mol% of the wet mix. The sweep gas varies in the atlas while the remaining dry gases keep their ratios.'
      for (const [label, value] of [
        ['Molar mass · dry / wet', b.dryMolar.toFixed(3) + ' / ' + b.molar.toFixed(3) + ' g/mol'],
        ['Wet density', b.density.toFixed(4) + ' kg/m³'],
        ['Dry Cp / Cv', b.dryCp.toFixed(1) + ' / ' + b.dryCv.toFixed(1) + ' J/(kg K)'],
        ['Dry heat capacity ratio', b.dryGamma.toFixed(3)],
        ['Dry lapse rate', b.lapse.toFixed(2) + ' K/km'],
        ['Pressure scale height', (b.height / 1000).toFixed(2) + ' km'],
        ['Mass above launch level', b.column.toFixed(1) + ' kg/m²'],
        ['Global shell estimate', b.airMass.toExponential(3) + ' kg'],
        ['Inferred planet mass', b.planetMass.toExponential(3) + ' kg'],
        ['Column heat capacity', (b.heatCapacity / 1e6).toFixed(2) + ' MJ/(m² K)'],
        [
          'Mean T · ' + b.windowKm + ' km · ' + (100 * b.sampleFraction).toFixed(1) + '% of mass',
          b.meanT.toFixed(2) + ' K',
        ],
        ['Absorbed global flux', b.absorbed.toFixed(2) + ' W/m²'],
        ['Equilibrium temperature', b.equilibrium.toFixed(2) + ' K'],
        ['Launch warming · 15 min', b.launchHeating.toFixed(4) + ' K'],
      ]) {
        const row = document.createElement('div')
        row.className = 'values'
        for (const text of [label, value]) {
          const el = document.createElement('span')
          el.textContent = text
          row.append(el)
        }
        $('gasReadout').append(row)
      }
      $('applyMix').disabled = false
    } catch (e) {
      $('gasError').textContent = e.message
    }
  }
  $('basis').onchange = (e) => {
    try {
      const mol = normalize(parts, p.liquid, basis === 'mass')
      basis = e.target.value
      for (const k in inputs) parts[k] = (mol[k] || 0) * (basis === 'mass' ? gases[k][2] : 1)
      const sum = Object.values(parts).reduce((a, b) => a + b, 0)
      for (const k in inputs) inputs[k].value = parts[k] = +((100 * parts[k]) / sum).toPrecision(12)
      refresh()
    } catch {
      e.target.value = basis
    }
  }
  $('gasPreset').onchange = (e) => load(+e.target.value)
  $('variable').onchange = refresh
  $('applyMix').onclick = () => {
    modal.close()
    apply(trial)
  }
  $('makeMix').onclick = () => {
    $('gasPreset').value = 0
    load(0)
    modal.showModal()
    modal.scrollTop = 0
  }
}
