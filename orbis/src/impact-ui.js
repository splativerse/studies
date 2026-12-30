import { $, button, fmt, facts } from '../../atlas/ui.js'
import { recipes, fields, preset, collision } from './impact.js'
import { request } from './draw.js'
import { layers } from './interior.js'
export function mixer(change) {
  const controls = {}
  for (const name of Object.keys(recipes)) $('presets').append(button(name, () => change(preset(name))))
  for (const [k, [title, min, max, step]] of Object.entries(fields)) {
    const label = document.createElement('label'),
      input = document.createElement('input'),
      out = document.createElement('output')
    label.className = 'control'
    Object.assign(input, { type: 'range', min, max, step, id: 'mix-' + k })
    label.append(out, title, input)
    input.oninput = () => change({ [k]: +input.value })
    $(k.startsWith('a') ? 'target' : k.startsWith('b') ? 'impactor' : 'collisionControls').append(label)
    controls[k] = { input, out }
  }
  const last = {}
  return (q, seed) => {
    for (const [k, { input, out }] of Object.entries(controls)) {
      input.value = q[k]
      out.textContent = fmt(q[k]) + (fields[k][4] || '%')
    }
    for (const [i, name] of Object.keys(recipes).entries())
      $('presets').children[i].setAttribute(
        'aria-pressed',
        Object.entries(preset(name)).every(([k, v]) => q[k] === v),
      )
    const item = collision(q)
    const { impact: m } = item
    for (const [k, id] of [
      ['a', 'target'],
      ['b', 'impactor'],
    ]) {
      const key = [seed, q[k + 'Water'], q[k + 'Metal'], q[k + 'Mass']].join('/')
      if (key === last[id]) continue
      last[id] = key
      const body = { core: q[k + 'Mass'], mass: q[k + 'Mass'], gas: 0, temp: 200, fraction: 0 }
      const sample = { body, p: { ice: q[k + 'Water'] }, shell: { kind: 'plume' } }
      request($(id + 'Disc'), 216, sample, seed + (k === 'a' ? 100 : 200), 0, {
        opening: 180,
        rows: layers(sample, q[k + 'Metal']),
      })
    }
    facts('energy', {
      'Impact energy per combined mass': fmt(m.specific) + ' MJ/kg',
      'Heat per retained silicate mass': fmt(m.dose) + ' MJ/kg',
      'Silicate ejecta': fmt(m.ejecta) + ' M⊕',
      'Water lost': fmt(m.escapedWater) + ' M⊕',
    })
    $('heatNote').textContent =
      'At an illustrative 1.5 MJ/kg to heat and melt silicate, this supplies ' +
      fmt(m.dose / 1.5) +
      ' times the bulk energy budget. Local heating and vaporization can change how much actually melts.'
    return item
  }
}
export function report({ body, shell, impact: m, baseline }) {
  $('location').textContent = 'Cooled remnant · 4.5 Gyr'
  $('family').textContent = 'Impact remnant'
  facts('facts', {
    'Remnant mass': fmt(body.mass) + ' M⊕',
    'Core share': fmt((100 * m.core) / body.mass) + '%',
    'Mantle water': fmt(m.mixedWater) + ' M⊕',
    'Outer water': fmt(m.outerWater) + ' M⊕',
    'Mantle metal': fmt(m.mixedMetal) + ' M⊕',
    Silicates: fmt(m.silicate) + ' M⊕',
  })
  $('caption').textContent =
    'The cutaway shows one possible redistribution after cooling. The target core survives and all metal stays in the body.'
  $('geo').textContent =
    'Intact shell · ' +
    baseline.name +
    '. With the selected weakening · ' +
    shell.name +
    '. Water in the mantle enables this experiment. Its effect on strength is an assumption. A metal core alone cannot tell us whether a dynamo runs.'
  $('history').hidden = true
  $('explain').textContent =
    body.code +
    ' uses the surviving mass and water budget at Earth’s incident flux. Material ejected into orbit is counted separately.'
}
