import { dwarfs } from '../../atlas/dwarfs.js'
export { dwarfs }
export const other = [
  ['Sun', 5772, 1, 1, 'G2 V · Solar reference'],
  ['K giant', 4600, 21, 1.8, 'III · Giant scenario'],
  ['Blue supergiant', 18000, 38, 22, 'I · Supergiant scenario'],
  ['Red supergiant', 3600, 730, 15, 'I · Supergiant scenario'],
  ['White dwarf', 13500, 0.012, 0.6, 'D · Cooling remnant'],
  ['Brown dwarf', 1200, 0.1, 0.045, 'Substellar scenario'],
]
export const stars = [...dwarfs, ...other]
export function physical([id, T, R, M], distance, albedo) {
  const luminosity = R ** 2 * (T / 5772) ** 4
  const peak = 2897772 / T
  const flux = (1361 * luminosity) / distance ** 2
  const equilibrium = ((flux * (1 - albedo)) / (4 * 5.670374419e-8)) ** 0.25
  const radiusAU = R * 0.00465047
  return { id, T, R, M, luminosity, peak, flux, equilibrium, radiusAU, equalFluxAU: Math.sqrt(luminosity) }
}
export function radiance(nm, t) {
  const x = 1.438776877e7 / (nm * t)
  return ((x / 4.965114) ** 5 * Math.expm1(4.965114)) / Math.expm1(x)
}
// Three broad visual channels relative to a solar white point.
export function color(t) {
  const rgb = [640, 540, 445].map((nm) => radiance(nm, t) / radiance(nm, 5772))
  const max = Math.max(...rgb)
  return rgb.map((x) => Math.round(255 * (x / max) ** 0.48))
}
