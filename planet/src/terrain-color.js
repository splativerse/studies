import { clamp, mix } from '../../atlas/paint.js'

// Use the background climate, so passing fronts can't recolour the ground.
// The seasonal term at the equator contains only the stellar heating offset.
export function landClimate(field) {
  return field.medium === 'water' && field.settings.pressure
    ? field.settings.temperature + (field.season?.heat(0) ?? 0)
    : null
}

// Annual latitude terms from Atmos (16) and the deposit cycle (8), with
// the same 4.6 degrees/km lapse as the surface. This is exposed rock only.
export function exposedLand(rgb, equator, y, metres) {
  if (equator === null) return rgb
  const warmth = equator - 24 * y * y - 0.0046 * Math.max(0, metres)
  const t = clamp((12 - warmth) / 10)
  if (!t) return rgb
  const cold = t * t * (3 - 2 * t)
  const [r, g, b] = rgb
  const stone = 0.3 * r + 0.5 * g + 0.2 * b
  return [mix(r, stone * 1.04, cold), mix(g, stone, cold), mix(b, stone * 0.96, cold)]
}

// Illustrative plate terrain palette shared by the study and orbital review.
// Pale rock at high elevation is independent of seasonal snow and sea ice.
export function groundColor(metres, arid) {
  const high = clamp((metres - 60) / 1170) ** 0.8
  const summit = clamp((metres - 1700) / 1850)
  return [
    28 + 80 * arid + 84 * high + 53 * summit,
    74 + 44 * arid + 37 * high + 80 * summit,
    61 + 10 * arid + 28 * high + 130 * summit,
  ]
}
export const shelfColor = (h) => 0.7 * Math.exp(h / 320) + 0.3 * Math.exp(h / 2200)
