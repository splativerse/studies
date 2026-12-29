// Measure coherent, abrupt changes in the residual, perpendicular to each
// axis. Keep windows local so opposite errors in one plane cannot cancel.
// Averaging two offsets reduces sensitivity to the chosen window boundaries.
export function banding(v, fit, width = 12) {
  const { n, sigma } = v
  const size = Math.ceil(n / width) + 1
  let total = 0
  const out = [0, 0, 0]
  for (const shift of [0, Math.floor(width / 2)]) {
    const windows = Array.from({ length: 3 }, () => new Float64Array(size * size * n))
    const coord = Array.from({ length: n }, (_, i) => Math.floor((i + shift) / width))
    for (let z = 0, i = 0; z < n; z++)
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++, i++) {
          total += sigma[i]
          const d = fit.sigma[i] - sigma[i]
          if (!d) continue
          windows[0][x + n * (coord[y] + size * coord[z])] += d
          windows[1][y + n * (coord[x] + size * coord[z])] += d
          windows[2][z + n * (coord[x] + size * coord[y])] += d
        }
    windows.forEach((a, axis) => {
      for (let j = 0; j < a.length; j += n)
        for (let k = j + 1; k < j + n - 1; k++) out[axis] += Math.abs(a[k - 1] - 2 * a[k] + a[k + 1])
    })
  }
  return out.map((x) => (total ? x / total : 0))
}
