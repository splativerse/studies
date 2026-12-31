import { blank, taxonomy, validateWorld } from './classification.js'

// Each axis is a bundle of related inputs. No occurrence rates are implied.
const bodies = [
  // mass (Earth), metal, carbon compounds, water, other volatiles, H/He, water phase
  [1, 32, 0.1, 0.023, 0.1, 0],
  [0.055, 68, 0, 0, 0, 0],
  [3, 15, 1, 55, 1, 0],
  [3, 28, 42, 1, 0, 0],
  [17, 10, 0, 40, 19, 14, 'Supercritical'],
  [318, 2, 0, 6, 0, 89, 'Supercritical'],
].map(([mass, metal, carbon, water, other, gas, phase = 'Condensed']) => ({
  mass,
  metal,
  carbon,
  water,
  other,
  gas,
  phase,
  shape: 'Auto',
}))
const thermal = [
  [288, 254, 'Greenhouse'],
  [94, 82, 'Greenhouse'],
  [220, 220, 'Radiative'],
  [440, 439.6, 'Radiative'],
  [737, 226.6, 'Runaway greenhouse'],
  [72, 48, 'Internally heated'],
  [1100, 1100, 'Radiative'],
  [310, 280, 'Greenhouse'],
  [390, 360, 'Greenhouse'],
].map(([temp, equilibrium, heating]) => ({ temp, equilibrium, heating }))
const atmospheres = [
  [1, 'N₂'],
  [92, 'CO₂'],
  [5e-15, 'Unknown'],
  [1e-5, 'N₂'],
  [0.006, 'CO₂'],
  [1.5, 'N₂'],
  [10, 'N₂'],
  [150, 'CO₂'],
].map(([pressure, atmosphere]) => ({ pressure, atmosphere }))
const surfaces = [
  [0, 'Water', 0],
  [2, 'Methane', 0.3],
  [2, 'Water', 0.1],
  [71, 'Water', 3.7],
  [30, 'Ammonia', 1],
  [100, 'Water', 30],
  [100, 'Water', 220, 'VII'],
].map(([coverage, liquid, depth, floor = 'None']) => ({
  coverage,
  liquid,
  depth,
  floor,
  surfaceIce: blank.surfaceIce,
}))

export function scenarios(fixed = null) {
  const rows = []
  const vary = (axis, key) =>
    fixed?.[key] ? [Object.fromEntries(Object.keys(axis[0]).map((k) => [k, fixed.world[k]]))] : axis
  for (const body of vary(bodies, 'body')) {
    const hidden = taxonomy({ ...blank, ...body }).hidden
    const air =
      hidden && !fixed?.air
        ? [{ pressure: null, atmosphere: body.gas >= 1 ? 'H₂/He' : 'Unknown' }]
        : vary(atmospheres, 'air')
    for (const weather of vary(thermal, 'thermal')) {
      for (const envelope of air) {
        for (const surface of vary(surfaces, 'surface')) {
          const q = validateWorld({ ...body, ...weather, ...envelope, ...surface })
          const t = taxonomy(q)
          rows.push({ id: rows.length + 1, q, t })
        }
      }
    }
  }
  return rows
}
export function requestLabel(q) {
  if (!q.coverage) return 'None'
  const floor = q.floor === 'None' ? '' : ' · ice ' + q.floor
  return q.coverage + '% ' + q.liquid.toLowerCase() + floor
}
export function csv(rows, seed) {
  const quote = (value) => '"' + String(value ?? '').replaceAll('"', '""') + '"'
  const line = (cols) => cols.map(quote).join(',')
  const fields = Object.keys(blank)
  return [
    line([
      'id',
      'seed',
      'status',
      'reasons',
      'classification',
      'temperatureBasis',
      'pressureClass',
      'regime',
      ...fields,
    ]),
    ...rows.map(({ id, q, t }) =>
      line([
        id,
        seed,
        t.check.status,
        t.check.reasons.join(' '),
        t.name,
        t.basis,
        t.pressure,
        t.regime,
        ...fields.map((k) => q[k]),
      ]),
    ),
  ].join('\r\n')
}
