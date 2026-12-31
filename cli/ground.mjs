// Use the study's own defaults, validation and file loader. No scene or
// material generator is duplicated in the command line.
import * as plants from '../plantae/src/model.js'
import * as rocks from '../lithos/src/model.js'
import { compositions, fieldPreset, validateField, beds } from '../lithos/src/fields.js'

const stand = { mode: 'Solo', years: 0, woodDecay: 1, shelter: true, decay: true, grassDensity: 100 }
const deposit = { deposit: false, sorting: 50, fill: 65, secondary: 'Local', fraction: 0 }
export function options(study) {
  const plant = study === 'plantae'
  const model = plant ? plants : rocks
  const presets = Object.keys(model.studies)
  const fields = plant ? [] : Object.keys(compositions)
  return {
    presets,
    fields,
    parameters: Object.fromEntries(
      Object.entries(model.fields).map(([k, f]) => [k, f.items ?? [f.min, f.max]]),
    ),
    arrangement: plant
      ? { ...stand, mode: ['Solo', 'Stand', 'Mixed'] }
      : { ...deposit, field: fieldPreset('Mixed sizes', rocks.defaults), beds },
  }
}

export function sample(name, preset, seed, changes, input) {
  const plant = name === 'plantae'
  const model = plant ? plants : rocks
  if (preset && input) throw Error('Choose either a preset or an input file.')
  const pkey = plant ? 'parameters' : 'params'
  if (input && (!input[pkey] || input.version !== 1 || (!plant && input.tool !== 'Lithos')))
    throw Error('Expected a saved ' + name + ' sample')
  const field =
    !plant && preset && Object.hasOwn(compositions, preset) ? fieldPreset(preset, rocks.defaults) : null
  if (preset && !field && !Object.hasOwn(model.studies, preset)) throw Error('Unknown preset ' + preset)
  const params = { ...model.defaults, ...(input?.[pkey] ?? field?.params ?? model.studies[preset]?.[0]) }
  const extras = plant ? { ...stand, ...input?.settings } : { ...deposit, ...field }
  if (!plant && input)
    for (const k of Object.keys(input.composition ? fieldPreset('Mixed sizes', params) : deposit))
      if (k in input) extras[k] = input[k]
  delete extras.params
  for (const [key, value] of changes) {
    const target = Object.hasOwn(model.fields, key) ? params : extras
    if (!Object.hasOwn(target, key) || key === 'composition')
      throw Error('Unknown parameter ' + key + ' for this preset')
    const original = target[key]
    if (typeof original === 'boolean' && !['true', 'false'].includes(value))
      throw Error('Expected true or false for ' + key)
    target[key] =
      typeof original === 'boolean' ? value === 'true' : typeof original === 'number' ? Number(value) : value
  }
  seed = seed ?? input?.seed ?? 1729
  model.validate(seed, params)
  if (plant) {
    if (!['Solo', 'Stand', 'Mixed'].includes(extras.mode)) throw Error('Invalid mode')
    for (const [k, max] of [
      ['years', 100],
      ['grassDensity', 150],
      ['woodDecay', 1],
    ]) {
      const value = extras[k],
        units = k === 'woodDecay' ? 100 : 1
      if (!Number.isFinite(value) || value < 0 || value > max || Math.round(value * units) / units !== value)
        throw Error('Invalid ' + k)
    }
    return { version: 1, seed, parameters: params, settings: extras }
  }
  if (extras.composition) {
    if (!extras.deposit) throw Error('Field presets require a deposit')
    validateField(seed, params, extras)
  }
  for (const k of ['fill', 'fraction', 'sorting'])
    if (!Number.isInteger(extras[k]) || extras[k] < 0 || extras[k] > 100) throw Error('Invalid ' + k)
  rocks.validate(seed, { ...params, material: extras.secondary })
  return { tool: 'Lithos', version: 1, seed, params, ...extras }
}
