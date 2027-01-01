// Local redistribution on one agreed 90 m chart. The climate provider owns
// phase, supply and melt. No station model, temperature threshold or noise.
export const snowPitchM = 90
const stride = 128
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

// Wind points downwind in chart axes. Poleward illumination is signed
// positive north of the equator. All terms below are visual heuristics.
export function retention(
  heightM,
  n,
  { gravity, windEast, windSouth, poleward, mobility = 1, heightScaleM = 420, hollowScaleM = 35 },
) {
  if (
    ![gravity, windEast, windSouth, poleward, mobility, heightScaleM, hollowScaleM].every(Number.isFinite) ||
    gravity <= 0 ||
    Math.abs(poleward) > 1 ||
    mobility < 0 ||
    heightScaleM <= 0 ||
    hollowScaleM <= 0
  )
    throw Error('Invalid snow forcing')
  if (!Number.isInteger(n) || n < 2 || heightM.length !== n * n || !heightM.every(Number.isFinite))
    throw Error('Invalid terrain')
  // A different vertical datum must not change retention or saturate the aspect terms.
  const datumM = heightM.reduce((sum, h) => sum + h, 0) / heightM.length
  const speed = Math.hypot(windEast, windSouth)
  const drift = Math.tanh((mobility * speed ** 2) / (gravity * snowPitchM))
  const east = windEast / (speed || 1),
    south = windSouth / (speed || 1)
  const result = new Float32Array(n * n)
  for (let i = 0; i < heightM.length; i++) {
    const x = i % n,
      y = Math.floor(i / n)
    const left = x ? i - 1 : i,
      right = x + 1 < n ? i + 1 : i
    const top = y ? i - n : i,
      bottom = y + 1 < n ? i + n : i
    const dx = (heightM[right] - heightM[left]) / ((right - left) * snowPitchM)
    const dy = (heightM[bottom] - heightM[top]) / (((bottom - top) / n) * snowPitchM)
    const slope2 = dx * dx + dy * dy
    const shadow = poleward * Math.tanh(4 * dy)
    const shelter = -drift * Math.tanh(5 * (dx * east + dy * south))
    const rim =
      (heightM[i - Math.min(6, x)] +
        heightM[i + Math.min(6, n - x - 1)] +
        heightM[i - n * Math.min(6, y)] +
        heightM[i + n * Math.min(6, n - y - 1)]) /
      4
    const concavity = Math.tanh((rim - heightM[i]) / hollowScaleM)
    const cling = 1 / (1 + 6 * slope2)
    result[i] =
      cling *
      Math.exp(
        clamp((heightM[i] - datumM) / heightScaleM, -4, 4) + 1.4 * shadow + 1.1 * shelter + 0.85 * concavity,
      )
  }
  return result
}

// Each sample contributes its available mass to four overlapping budgets.
// Return those same budgets in proportion to local supply times retention.
// Splitting seasonal excess and surviving mass keeps 0 <= persistent <= total.
export function placeSnow({ n, wet, mass, persistent, preference }) {
  const size = n * n
  if (!Number.isInteger(n) || n < 2 || [mass, persistent, wet, preference].some((a) => a.length !== size))
    throw Error('Invalid snow grid')
  const width = Math.ceil(n / stride) + 1
  const totals = new Float64Array(width * width * 4)
  const snowKgM2 = new Float32Array(size),
    persistentSnowKgM2 = new Float32Array(size)
  for (let i = 0; i < size; i++) {
    if (
      !Number.isFinite(mass[i]) ||
      !Number.isFinite(persistent[i]) ||
      persistent[i] < 0 ||
      persistent[i] > mass[i] ||
      !Number.isFinite(preference[i]) ||
      preference[i] <= 0
    )
      throw Error('Invalid snow sample')
    if (wet[i] || !mass[i]) continue
    const x = (i % n) / stride,
      y = Math.floor(i / n) / stride
    const a = x % 1,
      b = y % 1,
      k = Math.floor(y) * width + Math.floor(x)
    for (let j = 0; j < 4; j++) {
      const q = (j & 1 ? a : 1 - a) * (j & 2 ? b : 1 - b)
      const at = 4 * (k + (j & 1) + (j & 2 ? width : 0))
      const floor = q * persistent[i],
        extra = q * (mass[i] - persistent[i])
      totals[at] += floor
      totals[at + 1] += floor * preference[i]
      totals[at + 2] += extra
      totals[at + 3] += extra * preference[i]
    }
  }
  for (let i = 0; i < totals.length; i += 2) totals[i] /= totals[i + 1] || 1
  for (let i = 0; i < size; i++) {
    if (wet[i] || !mass[i]) continue
    const x = (i % n) / stride,
      y = Math.floor(i / n) / stride
    const a = x % 1,
      b = y % 1,
      k = Math.floor(y) * width + Math.floor(x)
    let floor = 0,
      extra = 0
    for (let j = 0; j < 4; j++) {
      const q = (j & 1 ? a : 1 - a) * (j & 2 ? b : 1 - b)
      const at = 4 * (k + (j & 1) + (j & 2 ? width : 0))
      floor += q * totals[at]
      extra += q * totals[at + 2]
    }
    const minimum = persistent[i] * preference[i] * floor
    persistentSnowKgM2[i] = minimum
    snowKgM2[i] = minimum + (mass[i] - persistent[i]) * preference[i] * extra
  }
  return { snowKgM2, persistentSnowKgM2 }
}

// Extract overlapping pages only after normalizing the agreed chart.
export function snowPage(grid, n, x, y, size = 65) {
  if (
    ![n, x, y, size].every(Number.isInteger) ||
    grid.length !== n * n ||
    x < 0 ||
    y < 0 ||
    size < 1 ||
    x + size > n ||
    y + size > n
  )
    throw Error('Snow page outside chart')
  const out = new Float32Array(size * size)
  for (let j = 0; j < size; j++) {
    const start = (j + y) * n + x
    out.set(grid.subarray(start, start + size), j * size)
  }
  return out
}
