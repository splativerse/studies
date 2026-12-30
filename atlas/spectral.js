import { stride } from './field.js'
// Rest-frame wavelength grid with 1 nm spacing, inclusive of both ends.
export const grid = Array.from({ length: 2201 }, (_, i) => i + 300)
export const bandDefaults = { nm: 550, mono: false }
export function validateBand(p) {
  if (!Number.isInteger(p.nm) || p.nm < 300 || p.nm > 2500 || typeof p.mono !== 'boolean')
    throw Error('Invalid band')
}
// Planck B_lambda normalized at the maximum within this interval.
export function continuum(nm, T) {
  const peak = Math.max(300, Math.min(2500, 2897772 / T))
  return ((peak / nm) ** 5 * Math.expm1(1.438776877e7 / (peak * T))) / Math.expm1(1.438776877e7 / (nm * T))
}
// Cardelli, Clayton & Mathis 1989, R_V=3.1. Only the branches needed here.
export function extinction(nm) {
  const x = 1000 / nm
  if (x < 1.1) return (0.574 - 0.527 / 3.1) * x ** 1.61
  if (x >= 3.3)
    return (
      1.752 -
      0.316 * x -
      0.104 / ((x - 4.67) ** 2 + 0.341) +
      (-3.09 + 1.825 * x + 1.206 / ((x - 4.62) ** 2 + 0.263)) / 3.1
    )
  const y = x - 1.82
  const poly = (coeff) => coeff.reduce((s, c) => s * y + c, 0)
  return (
    poly([0.32999, -0.7753, 0.01979, 0.72085, -0.02427, -0.50447, 0.17699, 1]) +
    poly([-2.09002, 5.3026, -0.62251, -5.38434, 1.07233, 2.28305, 1.41338, 0]) / 3.1
  )
}
const line = (nm, center) => Math.exp(-0.5 * ((nm - center) / 3) ** 2)
const h = (nm) =>
  line(nm, 656.3) +
  0.35 * line(nm, 486.1) +
  0.16 * line(nm, 434) +
  0.06 * line(nm, 1282) +
  0.12 * line(nm, 1875) +
  0.015 * line(nm, 2166)
const profiles = {
  cool: (nm) => continuum(nm, 4000),
  solar: (nm) => continuum(nm, 5772),
  young: (nm) => continuum(nm, 11000),
  hot: (nm) => continuum(nm, 32000),
  gas: (nm) => 0.18 * continuum(nm, 8200) + 3 * h(nm),
  oxygen: (nm) => 0.13 * continuum(nm, 11000) + 2.8 * line(nm, 500.7) + 0.94 * line(nm, 495.9) + 0.66 * h(nm),
  dust: extinction,
  reflection: (nm) => continuum(nm, 10500) * (450 / nm) ** 1.3,
  plasma: (nm) => 0.035 * (550 / nm) ** 2 * Math.exp(-1.438776877e7 / (nm * 1e7)),
}
export const templates = Object.fromEntries(
  Object.entries(profiles).map(([id, fn]) => [id, Float64Array.from(grid, fn)]),
)
const lightTypes = ['cool', 'young', 'solar', 'cool']
function template(p, a, j, key) {
  const hot = a[j + 12] > a[j + 10]
  if (a[j + 13] === 2)
    return p.id === 'nursery'
      ? lightTypes[Math.floor(j / (stride * 3))]
      : ['planetary', 'hii'].includes(p.id)
        ? 'hot'
        : p.id === 'reflection'
          ? 'young'
          : 'solar'
  if (p.id === 'dark' || key === 'dust') return 'dust'
  if (['planetary', 'hii', 'remnant'].includes(p.id)) return hot ? 'oxygen' : 'gas'
  if (key === 'hii' || key === 'gas') return 'gas'
  if (['molecular', 'cirrus', 'reflection'].includes(p.id) || key === 'clouds') return 'reflection'
  if (p.id === 'nursery') return hot ? 'reflection' : 'gas'
  if (['cluster', 'group'].includes(p.id) && a[j + 13] === 0) return 'plasma'
  if (['bulge', 'bar', 'halo', 'thick', 'nucleus', 'globular'].includes(key)) return 'cool'
  if (['arms', 'open'].includes(key)) return 'young'
  if (['belt', 'oort', 'disk', 'ring'].includes(p.id)) return 'solar'
  return hot ? 'young' : a[j + 12] < 0.6 * a[j + 10] ? 'cool' : 'solar'
}
export function selectBand(field, p) {
  const { nm, mono } = p
  const a = field.rows,
    rows = mono ? a.slice() : a
  const weights = {}
  const opacity = extinction(nm)
  let pop = 0
  for (let j = 0; j < a.length; j += stride) {
    if (field.populations?.[pop + 1]?.start === j / stride) pop++
    const key = p.layer || field.populations?.[pop]?.key
    const id = template(p, a, j, key)
    if (id !== 'dust' || p.id === 'dark' || p.layer === 'dust') weights[id] = (weights[id] || 0) + a[j + 9]
    if (mono) {
      const value = templates[id][nm - 300]
      rows.fill(value, j + 10, j + 13)
      if (a[j + 13] === 3 && p.layer !== 'dust') rows[j + 9] *= opacity
      for (let k = 0; k < field.lights.length; k++) rows[j + 18 + k] *= opacity
    }
  }
  const values = new Float64Array(grid.length)
  for (const [key, amount] of Object.entries(weights)) {
    const profile = templates[key]
    for (let i = 0; i < values.length; i++) values[i] += profile[i] * amount
  }
  const data = {
    values,
    weights,
    quantity: weights.dust
      ? 'Relative extinction'
      : 'Weighted source response before lighting and extinction',
  }
  if (!mono) return { data, scene: field }
  const lights = field.lights.map((light, i) => {
    const value = p.id === 'nursery' ? templates[lightTypes[i]][nm - 300] : 1
    return { ...light, color: [value, value, value] }
  })
  const scene = { ...field, rows, lights }
  if (field.background) {
    const bg = field.background.rows.slice()
    for (let j = 0; j < bg.length; j += stride) bg.fill(templates.solar[nm - 300], j + 10, j + 13)
    scene.background = { ...field.background, rows: bg }
  }
  return { data, scene }
}
