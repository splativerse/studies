import { climate, climateDefaults, screen } from './climate.js'
import { classify, defaults, surface } from './model.js'

// Orbis conventions. World inventories are percentages of total mass.
export const jupiterMass = 318
export const bands = ['Frigid', 'Cold', 'Cool', 'Temperate', 'Warm', 'Hot', 'Torrid']
export const temperature = (kelvin) => bands[[90, 170, 250, 330, 500, 1000].filter((t) => kelvin >= t).length]
const scales = {
  Earth: [0.002, 0.02, 0.2, 2, 10],
  Neptune: [4, 10, 25, 62.5],
  Jupiter: [0.2, 2, 10],
}
export function massClass(mass, family) {
  const scale = scales[family]
  const ratio = family === 'Jupiter' ? jupiterMass : 1
  const i = scale.filter((edge) => mass >= edge * ratio).length
  const prefix = ['Micro', 'Mini', 'Sub', '', 'Super', 'Mega'][5 - scale.length + i]
  return {
    family,
    prefix,
    name: prefix ? prefix + '-' + family : family,
    lower: scale[i - 1] ?? 0,
    upper: scale[i] ?? null,
    unit: ratio === 1 ? 'M⊕' : 'M♃',
  }
}

export const blank = {
  mass: 1,
  temp: 288,
  ...climateDefaults,
  shape: 'Auto',
  metal: 32,
  carbon: 0,
  water: 0.023,
  other: 0,
  gas: 0,
  phase: 'Condensed',
  pressure: 1,
  coverage: 71,
  liquid: 'Water',
  depth: 3.7,
  floor: 'None',
  surfaceIce: 'Unspecified',
}
export const choices = {
  shape: ['Auto', 'Round', 'Irregular'],
  phase: ['Condensed', 'Vapor', 'Supercritical'],
  atmosphere: ['Unknown', 'N₂', 'CO₂', 'H₂/He', 'H₂O', 'CH₄', 'NH₃', 'Other'],
  heating: ['Unknown', 'Radiative', 'Greenhouse', 'Runaway greenhouse', 'Internally heated'],
  liquid: ['Water', 'Methane', 'Hydrocarbons', 'Ammonia', 'Other'],
  floor: ['None', 'VI', 'VII'],
  surfaceIce: ['Unspecified', 'Water ice', 'Nitrogen ice', 'Methane ice'],
}
export function silicates(q) {
  const left = 100 - (q.metal + q.carbon + q.water + q.other + q.gas)
  return Math.abs(left) < 1e-12 ? 0 : left
}
export function validateWorld(input) {
  input = { ...climateDefaults, surfaceIce: blank.surfaceIce, ...input }
  const q = {}
  for (const k of Object.keys(blank)) {
    const v = input[k]
    if (choices[k]) {
      if (!choices[k].includes(v)) throw Error('Choose a valid ' + k + '.')
    } else if (!['pressure', 'temp', 'equilibrium'].includes(k) || v !== null) {
      const max = { mass: 1e6, temp: 1e6, equilibrium: 1e6, pressure: 1e12, depth: 1e6 }[k] ?? 100
      if (!Number.isFinite(v) || v < 0 || v > max || (k === 'mass' && v < 1e-30))
        throw Error(
          'Check ' + k + ' and enter a value from ' + (k === 'mass' ? '1e-30' : '0') + ' to ' + max + '.',
        )
    }
    q[k] = v
  }
  if (q.temp === null && q.equilibrium === null) throw Error('Enter a surface or equilibrium temperature.')
  if (silicates(q) < 0) throw Error('The ingredients exceed 100% of the total mass. Reduce one share.')
  return q
}
function bulk(q) {
  // Order chooses a primary label. Preserve the other matches for mixed bodies.
  const matches = []
  if (q.gas > 25) matches.push('H/He-rich')
  if (q.metal > 50) matches.push('Metal-rich')
  if (q.carbon > 25) matches.push('Carbon-rich')
  if (q.water > 25 && q.phase === 'Condensed') matches.push('Water-rich')
  if (!matches.length) {
    const fluid = q.gas >= 1 || q.other > 25 || (q.water > 25 && q.phase !== 'Condensed')
    matches.push(fluid ? 'Volatile envelope' : 'Rocky')
  }
  return matches
}
function exposure(q, hidden) {
  if (hidden) return 'No exposed surface'
  if (q.pressure === null) return 'Unknown'
  if (q.pressure < 1e-9) return 'Airless'
  if (!q.coverage) return 'Dry'
  if (q.coverage < 10) return 'Lakes'
  if (q.coverage < 100) return 'Seas'
  if (q.liquid === 'Water' && q.water > 0 && q.phase === 'Condensed' && q.depth >= 200 && q.floor !== 'None')
    return 'Ice-floored ocean'
  return 'Global ocean'
}
// The grid groups by the exposed terrain or envelope. Keep the pressure,
// liquid, bulk and mass labels independent of this browsing category.
function regime(q, surface, family) {
  if (surface === 'No exposed surface') return family === 'Jupiter' ? 'Hydrogen giants' : 'Deep envelopes'
  if (surface === 'Lakes') return 'Lake basins'
  if (surface === 'Seas') return 'Coastlands'
  if (surface.endsWith('ocean')) return 'Ocean cover'
  if (q.surfaceIce === 'Water ice') return 'Ice crust'
  if (q.surfaceIce === 'Nitrogen ice' || q.surfaceIce === 'Methane ice') return 'Volatile ice'
  if (surface === 'Airless') return 'Bare ground'
  if (surface === 'Dry') return 'Dry ground'
  return 'Unknown'
}
export function taxonomy(q) {
  const [composition, ...overlap] = bulk(q)
  const family =
    composition === 'H/He-rich' ? 'Jupiter' : composition === 'Volatile envelope' ? 'Neptune' : 'Earth'
  const hidden = family !== 'Earth' || q.gas >= 1
  const irregular = !hidden && (q.shape === 'Irregular' || (q.shape === 'Auto' && q.mass < 1e-4))
  const mass = irregular ? null : massClass(q.mass, family)
  const surface = exposure(q, hidden)
  const wet = ['Lakes', 'Seas', 'Ice-floored ocean', 'Global ocean'].includes(surface)
  const thermal = temperature(q.temp ?? q.equilibrium)
  const conditions = climate(q, hidden)
  const group = regime(q, surface, family)
  const ice = hidden || (wet && q.coverage === 100) ? 'Unspecified' : (q.surfaceIce ?? 'Unspecified')
  const name = [
    q.temp === null ? thermal + ' (equilibrium)' : thermal,
    ...(surface === 'Dry' && ice !== 'Unspecified'
      ? []
      : [surface === 'Unknown' ? 'Surface unknown' : surface]),
    ...(ice === 'Unspecified' ? [] : [ice]),
    composition,
    mass ? mass.name + ' class' : 'Irregular body',
    ...(['Unknown', 'Airless', 'Deep envelope'].includes(conditions.pressure) ? [] : [conditions.air]),
    ...(conditions.heating === 'Unknown' ? [] : [conditions.heating]),
  ].join(' · ')
  const t = {
    thermal,
    regime: group,
    ice,
    surface,
    composition,
    overlap,
    mass,
    name,
    hidden,
    wet,
    ...conditions,
  }
  return { ...t, check: screen(q, t) }
}

// Growth has no speciation or atmospheric pressure solution. Use the supplied
// volatile inventory as a condensed-water proxy, with a blank pressure.
export function fromItem({ body: b, p, impact: m }, dryMetal) {
  const percent = (x) => Number(((100 * x) / b.mass).toPrecision(14))
  const water = m ? m.water : (b.core * p.ice) / 100
  return {
    ...blank,
    mass: b.mass,
    temp: null,
    equilibrium: b.temp,
    water: percent(water),
    gas: percent(b.gas),
    metal: percent(m ? m.core + m.mixedMetal : ((b.core - water) * dryMetal) / 100),
    pressure: null,
    coverage: 0,
    depth: 0,
  }
}

export function specimen(input) {
  const q = validateWorld(input)
  const type = taxonomy(q)
  const temp = q.temp ?? q.equilibrium
  const { mass } = q,
    fraction = q.gas / 100
  const body = {
    ...classify(mass, fraction, (q.water + q.other) / 100, temp),
    mass,
    temp,
    core: mass * (1 - fraction),
    gas: mass * fraction,
    fraction,
    age: 4500,
  }
  const p = {
    ...defaults,
    ice: q.gas === 100 ? 0 : (100 * (q.water + q.other)) / (100 - q.gas),
    gas: body.gas,
    solids: body.core,
  }
  let shell
  if (type.hidden) shell = { kind: 'gas', name: 'Deep envelope' }
  else if (!type.mass) shell = { kind: 'clump', name: 'Irregular body' }
  else shell = surface(p, { ...body, mass: Math.max(1e-4, mass) }, false)
  return { body, p, shell, inventory: q, taxonomy: type }
}
