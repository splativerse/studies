import { media, defaults } from './physics.js'

export const pathFields = [['range', 'Range', 'm', 1, 1500, 1, 85]]
export const walls = [
  ['echo', 'Face A gap', 'm', 0, 200, 1, 0],
  ['slope', 'Face A slope', '°', -70, 70, 1, 0],
  ['second', 'Face B gap', 'm', 0, 200, 1, 0],
  ['tilt', 'Face B slope', '°', -70, 70, 1, 0],
  ['reflect', 'Reflection', '%', 0, 95, 1, 70],
  ['damping', 'Treble loss', 'dB', 0, 18, 1, 4],
]
export const controls = (p, sources) => [
  ...sources[p.source].fields,
  ...media[p.medium].fields,
  ...pathFields,
  ...walls,
]
export function recipe(sources, source, medium, seed = 1729) {
  const p = { source, seed, ...defaults(medium) }
  for (const [key, , , , , , value] of controls(p, sources)) p[key] = value
  return p
}
export function loadRecipe(data, id, sources) {
  if (data?.study !== id || data?.version !== 1) throw Error('Choose a saved ' + id + ' study.')
  const p = data.parameters
  if (
    !p ||
    !Object.hasOwn(sources, p.source) ||
    !Object.hasOwn(media, p.medium) ||
    !Number.isInteger(p.seed) ||
    p.seed < 0 ||
    p.seed > 4294967295
  )
    throw Error('Invalid study parameters.')
  const out = recipe(sources, p.source, p.medium, p.seed)
  for (const [key, label, , min, max, step] of controls(p, sources)) {
    const v = p[key],
      ticks = (v - min) / step
    if (!Number.isFinite(v) || v < min || v > max || Math.abs(ticks - Math.round(ticks)) > 1e-5)
      throw Error('Invalid ' + label)
    out[key] = v
  }
  return out
}
