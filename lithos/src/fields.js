import { defaults, studies, validate } from './model.js'

// Cohorts are relative to the long axis of the central specimen. Keep the
// matrix independent so an outcrop can sit on centimetre-scale material.
export const beds = [
  'Local sediment',
  'Ash & lapilli',
  'Ropy crust',
  'Clinker rubble',
  'Fractured crust',
  'Black sand',
]
export const bands = [
  { key: 'large', label: 'Large', min: 0.55, max: 0.98, limit: 24 },
  { key: 'medium', label: 'Medium', min: 0.145, max: 0.41, limit: 96 },
  { key: 'small', label: 'Small', min: 0.022, max: 0.105, limit: 360 },
]
// Reference study, substrate index, counts (large/medium/small),
// secondary material and chance, sorting, optional size override in mm.
export const compositions = {
  'Sandstone ledges': ['Desert strata', 0, 4, 19, 56, 'Sandstone', 0, 47],
  'Sandstone flakes': ['Desert strata', 0, 8, 47, 118, 'Sandstone', 0, 34],
  'Sandstone slabs': ['Desert strata', 0, 6, 28, 90, 'Sandstone', 0, 52],
  'Mixed sizes': [null, 0, 5, 28, 120, 'Local', 0, 42],
  'Basalt over tephra': ['Basalt over tephra', 1, 5, 21, 128, 'Scoria', 38, 26],
  'Pāhoehoe · rope folds': ['Pāhoehoe · rope folds', 2, 8, 13, 37, 'Basalt', 0, 74],
  'ʻAʻā · clinker': ['ʻAʻā · clinker', 3, 11, 68, 240, 'Scoria', 28, 43],
  'Andesite · block flow': ['Andesite · block flow', 4, 13, 44, 145, 'Basalt', 13, 48],
  'Scoria · cinder bed': ['Scoria · cinder bed', 1, 3, 31, 194, 'Basalt', 14, 20],
  'River boulder bar': ['River cobbles', 0, 4, 42, 216, 'Basalt', 42, 55, 3200],
  'Basalt strand': ['Basalt over tephra', 5, 4, 26, 114, 'Basalt', 0, 67, 1250],
  'Titan · ice shingle': ['Titan channel', 0, 7, 37, 146, 'Organic', 12, 53, 1850],
}
export function fieldPreset(name, base) {
  const [study, bed, large, medium, small, secondary, fraction, sorting, size] = compositions[name]
  const params = study ? { ...defaults, ...studies[study][0] } : { ...base }
  if (size) params.size = size
  if (name.startsWith('Sandstone ')) {
    const [form, fabric, joints] = {
      'Sandstone ledges': [37, 79, 66],
      'Sandstone flakes': [15, 21, 81],
      'Sandstone slabs': [46, 51, 98],
    }[name]
    Object.assign(params, {
      material: 'Sandstone',
      form,
      fabric,
      joints,
      transport: 4,
      cleavage: 84,
      roundness: 9,
    })
  }
  if (name === 'Basalt strand')
    Object.assign(params, {
      world: 'Earth river',
      origin: 'Quenching',
      exposure: 83,
      transport: 91,
      pores: 29,
      form: 34,
    })
  return {
    params,
    deposit: true,
    composition: name,
    bed: beds[bed],
    large,
    medium,
    small,
    spacing: bed === 2 ? 8 : bed === 3 ? 16 : bed === 4 ? 21 : 42,
    secondary,
    fraction,
    sorting,
  }
}
export function validateField(seed, p, options) {
  validate(seed, p)
  if (
    typeof options.composition !== 'string' ||
    !Object.hasOwn(compositions, options.composition) ||
    !beds.includes(options.bed)
  )
    throw Error('Invalid field composition')
  for (const { key, limit } of bands) {
    const count = options[key]
    if (!Number.isInteger(count) || count < 0 || count > limit) throw Error('Invalid ' + key + ' population')
  }
  if (
    ![options.fraction, options.sorting, options.spacing].every(
      (v) => Number.isFinite(v) && v >= 0 && v <= 100,
    )
  )
    throw Error('Invalid field proportions')
  validate(seed, { ...p, material: options.secondary })
}
export function bandLimits(size, band, sorting) {
  const center = Math.sqrt(band.min * band.max)
  const half = Math.log(band.max / band.min) * (0.5 - 0.004 * sorting)
  // Keep an intermediate scale of individually visible stones under
  // very large blocks, before handing off to the grain texture.
  if (band.key === 'small') size = Math.min(size, 5600)
  return [center * Math.exp(-half), center * Math.exp(half)].map((f) => Math.max(0.0625, f * size))
}
