// Pressure classes are local names for surface pressure, not mass density.
export function pressureClass(bar) {
  if (bar === null) return 'Unknown'
  const labels = ['Airless', 'Trace', 'Thin', 'Moderate', 'Dense', 'Massive']
  return labels[[1e-9, 1e-3, 0.1, 10, 100].filter((edge) => bar >= edge).length]
}
export const climateDefaults = { equilibrium: null, atmosphere: 'Unknown', heating: 'Unknown' }
export const climates = {
  'Frost plains': {
    // Pluto analogue. Bulk inventories are illustrative, in mass percent.
    mass: 0.00218,
    temp: 41,
    metal: 12,
    water: 30,
    carbon: 0.2,
    other: 0.1,
    pressure: 1e-5,
    atmosphere: 'N₂',
    coverage: 0,
    depth: 0,
    surfaceIce: 'Nitrogen ice',
  },
  Mercury: {
    mass: 0.055,
    temp: 440,
    equilibrium: 439.6,
    heating: 'Radiative',
    metal: 68,
    water: 0,
    pressure: 5e-15,
    coverage: 0,
    depth: 0,
  },
  Venus: {
    mass: 0.815,
    temp: 737,
    equilibrium: 226.6,
    atmosphere: 'CO₂',
    heating: 'Runaway greenhouse',
    metal: 32,
    water: 0,
    pressure: 92,
    coverage: 0,
    depth: 0,
  },
  'Rock and sea': { temp: 288, equilibrium: 254, atmosphere: 'N₂', heating: 'Greenhouse' },
}
export function climate(q, hidden) {
  const pressure = hidden ? 'Deep envelope' : pressureClass(q.pressure)
  const gas = pressure === 'Airless' ? 'None' : q.atmosphere
  const air = ['Airless', 'Deep envelope'].includes(pressure)
    ? pressure
    : pressure === 'Unknown'
      ? 'Pressure unknown'
      : pressure + ' ' + (gas === 'Unknown' ? 'atmosphere' : gas + ' atmosphere')
  const basis = q.temp === null ? 'Equilibrium' : hidden ? 'Reference' : 'Surface'
  const delta = q.temp === null || q.equilibrium === null ? null : q.temp - q.equilibrium
  return { pressure, gas, air, basis, delta, heating: q.heating }
}

// NIST Chemistry WebBook. Each row contains Tmin, Tmax, A, B, C.
// Use only the published fit ranges. T in K and saturation pressure in bar.
const phases = {
  Water: {
    triple: 0.0061,
    freeze: 273.16,
    critical: 647.096,
    fits: [
      [273, 303, 5.40221, 1838.675, -31.737],
      [304, 333, 5.20389, 1733.926, -39.485],
      [334, 363, 5.0768, 1659.793, -45.854],
      [344, 373, 5.08354, 1663.125, -45.622],
      [379, 573, 3.55959, 643.748, -198.043],
    ],
  },
  Methane: {
    triple: 0.1169,
    freeze: 90.67,
    critical: 190.6,
    fits: [[90.99, 189.99, 3.9895, 443.028, -0.49]],
  },
  Ammonia: {
    triple: 0.0606,
    freeze: 194.95,
    critical: 405.4,
    fits: [
      [164, 239.6, 3.18757, 506.713, -80.78],
      [239.6, 371.5, 4.86886, 1113.928, -10.409],
    ],
  },
}
export function saturation(liquid, T) {
  const fit = phases[liquid]?.fits.find(([lo, hi]) => T >= lo && T <= hi)
  if (!fit) return null
  const [, , a, b, c] = fit
  return 10 ** (a - b / (T + c))
}

// An Earth-density reference sphere, scaled by mass. This deliberately
// coarse budget check tolerates a factor of two in the inferred water share.
function waterBudget(q, excluded, review) {
  const radius = 6371 * Math.cbrt(q.mass)
  const share = (q.coverage * (1 - (1 - Math.min(q.depth / radius, 1)) ** 3)) / 5.51
  if (q.depth > radius) review.push('Depth exceeds the estimated radius.')
  if (share > 2 * q.water)
    excluded.push(
      'This ocean needs roughly ' + Number(share.toPrecision(3)) + '% water by mass, beyond the inventory.',
    )
  else if (share > q.water) review.push('The estimated ocean mass exceeds the available water.')
}

function condensation(q) {
  const { atmosphere, pressure: p, temp: T } = q
  if (T === null || p === null || p < 1e-9) return false
  // Total pressure bounds the dominant gas partial pressure from above.
  if (atmosphere === 'N₂' && T < 126.2)
    return T < 63.14 || T > 126 || p >= 10 ** (3.7362 - 264.651 / (T - 6.788))
  if (atmosphere === 'CO₂' && T < 304.23) {
    if (T >= 216.58) return p >= 5.185
    if (T >= 154.26 && T <= 195.89) return p >= 10 ** (6.81228 - 1301.679 / (T - 3.494))
    return T < 154.26 || p >= 1
  }
  const fluid = { 'CH₄': 'Methane', 'H₂O': 'Water', 'NH₃': 'Ammonia' }[atmosphere]
  return !!fluid && T < phases[fluid].critical && p >= (saturation(fluid, T) ?? 0)
}

// Only rule out violations of the stated single-temperature, pure-liquid
// assumptions. Missing context and ambiguous phase boundaries need review.
export function screen(q, t) {
  const excluded = [],
    review = []
  const { pressure: p, temp: T, liquid } = q
  if (T === null) review.push('Only equilibrium temperature is known.')
  if (!t.hidden && p === null) review.push('Surface pressure is unknown.')
  if (['Greenhouse', 'Runaway greenhouse'].includes(q.heating)) {
    if (t.pressure === 'Airless') excluded.push('Greenhouse heating requires an atmosphere.')
    else if (!t.hidden && p !== null && p < 0.1)
      review.push('Check whether this thin gas column can sustain the proposed warming.')
    else if (t.delta !== null && t.delta <= 0)
      review.push('There is no positive temperature offset to explain.')
  }
  if (q.surfaceIce && q.surfaceIce !== 'Unspecified') {
    if (t.hidden || (t.wet && q.coverage === 100)) excluded.push('No exposed ground for the requested ice.')
    if (q.surfaceIce === 'Water ice' && (!q.water || q.phase !== 'Condensed'))
      excluded.push('The inventory has no condensed water for the crust.')
    if (q.surfaceIce === 'Nitrogen ice' && !q.other) excluded.push('Include nitrogen in other volatiles.')
    if (q.surfaceIce === 'Methane ice' && !q.carbon) excluded.push('Include methane in carbon compounds.')
    const limit = { 'Water ice': 273.16, 'Nitrogen ice': 63.14, 'Methane ice': 90.67 }[q.surfaceIce]
    if (T !== null && T >= limit) review.push('Check local temperatures and pressure for solid ice.')
  }
  if (q.coverage > 0) {
    if (t.hidden) excluded.push('A deep envelope hides the proposed liquid surface.')
    else if (t.pressure === 'Airless') excluded.push('Exposed liquid requires an atmosphere.')
    else {
      if (liquid === 'Water' && (!q.water || q.phase !== 'Condensed'))
        excluded.push('The inventory has no condensed water.')
      else if (liquid === 'Water') waterBudget(q, excluded, review)
      if (liquid === 'Methane' && !q.carbon) excluded.push('The inventory has no carbon compounds.')
      if (liquid === 'Ammonia' && !q.other) excluded.push('The inventory has no other volatiles for ammonia.')
      const phase = phases[liquid]
      if (!phase) review.push('No pure-fluid curve for this liquid.')
      else if (p !== null && p < phase.triple)
        excluded.push('Pressure is below the ' + liquid.toLowerCase() + ' triple point.')
      else if (T !== null) {
        if (T >= phase.critical)
          excluded.push('At or above the ' + liquid.toLowerCase() + ' critical temperature.')
        else if (T < phase.freeze) {
          if (p === null || p > 10 || T > phase.freeze - 2)
            review.push('Freezing needs a pressure-dependent melting curve.')
          else excluded.push('Below the approximate freezing point of pure ' + liquid.toLowerCase() + '.')
        } else if (p !== null) {
          const vapor = saturation(liquid, T)
          if (vapor === null) review.push('Outside the vapor pressure fit.')
          else if (p < 0.98 * vapor)
            excluded.push(
              'Boils here. Saturation pressure is about ' + Number(vapor.toPrecision(3)) + ' bar.',
            )
          else if (p <= 1.02 * vapor) review.push('Within 2% of the boiling boundary.')
          else if (p > 100) review.push('High-pressure phases need a separate check.')
        }
      }
    }
  }
  if (!t.hidden && condensation(q)) review.push('Check condensation of the main gas at its partial pressure.')
  const status = excluded.length ? 'Excluded' : review.length ? 'Review' : 'Pass'
  return { status, reasons: [...excluded, ...review] }
}
