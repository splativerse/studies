// Selected dwarf reference values from E. Mamajek, 2022-04-16. See STUDY.md.
export const dwarfs = [
  ['O3V', 44900, 13.43, 59],
  ['O5V', 41400, 11.45, 43],
  ['O9V', 33300, 7.72, 20.2],
  ['B0V', 31400, 7.16, 17.7],
  ['B5V', 15700, 3.36, 4.7],
  ['B9V', 10700, 2.49, 2.75],
  ['A0V', 9700, 2.193, 2.18],
  ['A5V', 8100, 1.785, 1.88],
  ['A9V', 7400, 1.747, 1.75],
  ['F0V', 7220, 1.728, 1.61],
  ['F5V', 6550, 1.473, 1.33],
  ['F9V', 6050, 1.167, 1.13],
  ['G0V', 5930, 1.1, 1.06],
  ['G5V', 5660, 0.977, 0.98],
  ['G9V', 5380, 0.853, 0.9],
  ['K0V', 5270, 0.813, 0.88],
  ['K5V', 4440, 0.701, 0.7],
  ['K9V', 3930, 0.608, 0.59],
  ['M0V', 3850, 0.588, 0.57],
  ['M5V', 3060, 0.196, 0.162],
  ['M9V', 2380, 0.102, 0.079],
]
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
