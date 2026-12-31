import { clamp } from '../../atlas/paint.js'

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
