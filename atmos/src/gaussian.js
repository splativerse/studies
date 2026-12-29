import { stream } from './volume.js'
// Full 3D, extinction-weighted moments of disjoint voxel blocks. Rows are
// [center.xyz, Cxx,Cxy,Cxz,Cyy,Cyz,Czz, integrated extinction in m²].
export function fit(v, block = 4) {
  const { n, sigma, step, origin } = v
  if (!Number.isInteger(block) || block < 1 || block > n) throw Error('Invalid block width')
  const data = [],
    cells = []
  for (let k = 0; k < n; k += block)
    for (let j = 0; j < n; j += block)
      for (let i = 0; i < n; i += block) {
        let sum = 0,
          X = 0,
          Y = 0,
          Z = 0,
          xx = 0,
          xy = 0,
          xz = 0,
          yy = 0,
          yz = 0,
          zz = 0
        for (let z = k; z < Math.min(k + block, n); z++)
          for (let y = j; y < Math.min(j + block, n); y++)
            for (let x = i; x < Math.min(i + block, n); x++) {
              const a = sigma[x + n * (y + n * z)]
              if (!a) continue
              sum += a
              X += a * x
              Y += a * y
              Z += a * z
              xx += a * x * x
              xy += a * x * y
              xz += a * x * z
              yy += a * y * y
              yz += a * y * z
              zz += a * z * z
            }
        if (!sum) continue
        const [dx, dy, dz] = step
        X /= sum
        Y /= sum
        Z /= sum
        // Include the covariance of the voxel interior, even for one wet voxel.
        data.push(
          origin[0] + (X + 0.5) * dx,
          origin[1] + (Y + 0.5) * dy,
          origin[2] + (Z + 0.5) * dz,
          (xx / sum - X * X + 1 / 12) * dx * dx,
          (xy / sum - X * Y) * dx * dy,
          (xz / sum - X * Z) * dx * dz,
          (yy / sum - Y * Y + 1 / 12) * dy * dy,
          (yz / sum - Y * Z) * dy * dz,
          (zz / sum - Z * Z + 1 / 12) * dz * dz,
          sum * dx * dy * dz,
        )
        cells.push(i, j, k)
      }
  return { rows: Float32Array.from(data), cells: Uint16Array.from(cells), block, count: data.length / 10 }
}

// Sample the Gaussian mixture back on the original lattice. Renormalize
// each truncated kernel so that the discrete integral is conserved too.
export function reconstruct(v, { rows }, visit) {
  const {
    n,
    step: [dx, dy, dz],
    origin,
  } = v
  const sigma = new Float32Array(n ** 3)
  const weights = [],
    indices = []
  for (let t = 0; t < rows.length; t += 10) {
    const X = (rows[t] - origin[0]) / dx - 0.5,
      Y = (rows[t + 1] - origin[1]) / dy - 0.5,
      Z = (rows[t + 2] - origin[2]) / dz - 0.5
    const a = rows[t + 3] / dx ** 2,
      b = rows[t + 4] / dx / dy,
      c = rows[t + 5] / dx / dz,
      d = rows[t + 6] / dy ** 2,
      e = rows[t + 7] / dy / dz,
      f = rows[t + 8] / dz ** 2
    const A = d * f - e * e,
      B = c * e - b * f,
      C = b * e - c * d,
      D = a * f - c * c,
      E = b * c - a * e,
      F = a * d - b * b
    const det = a * A + b * B + c * C
    const bounds = (center, s) => [
      Math.max(0, Math.ceil(center - 3.5 * Math.sqrt(s))),
      Math.min(n - 1, Math.floor(center + 3.5 * Math.sqrt(s))),
    ]
    const [x0, x1] = bounds(X, a),
      [y0, y1] = bounds(Y, d),
      [z0, z1] = bounds(Z, f)
    let total = 0
    weights.length = indices.length = 0
    for (let k = z0; k <= z1; k++)
      for (let j = y0; j <= y1; j++)
        for (let i = x0; i <= x1; i++) {
          const x = i - X,
            y = j - Y,
            z = k - Z
          const q = (A * x * x + D * y * y + F * z * z + 2 * (B * x * y + C * x * z + E * y * z)) / det
          if (q > 12.25) continue
          const w = Math.exp(-0.5 * q)
          total += w
          weights.push(w)
          indices.push(i + n * (j + n * k))
        }
    if (!total) continue
    const gain = rows[t + 9] / (total * dx * dy * dz)
    if (visit) visit(t, indices, weights, gain)
    for (let i = 0; i < weights.length; i++) sigma[indices[i]] += gain * weights[i]
  }
  return { ...v, sigma }
}

// Best-first binary subdivision. Allocate the budget to extended, optically
// significant regions. Final moments always use the unmodified extinction.
const fractionForComparison = 0.28
export function adaptive(v, fraction = fractionForComparison) {
  if (!(fraction > 0 && fraction <= 1)) throw Error('Invalid fraction')
  const { n, sigma, origin, step } = v
  const fixed = fit(v, 4).count
  const budget = Math.ceil(fixed * fraction)
  const queue = []
  function node(lo, hi) {
    let sum = 0,
      X = 0,
      Y = 0,
      Z = 0,
      xx = 0,
      xy = 0,
      xz = 0,
      yy = 0,
      yz = 0,
      zz = 0,
      opacity = 0
    const min = [n, n, n],
      max = [0, 0, 0]
    for (let z = lo[2]; z < hi[2]; z++)
      for (let y = lo[1]; y < hi[1]; y++)
        for (let x = lo[0]; x < hi[0]; x++) {
          const w = sigma[x + n * (y + n * z)]
          if (!w) continue
          min[0] = Math.min(min[0], x)
          min[1] = Math.min(min[1], y)
          min[2] = Math.min(min[2], z)
          max[0] = Math.max(max[0], x + 1)
          max[1] = Math.max(max[1], y + 1)
          max[2] = Math.max(max[2], z + 1)
          sum += w
          X += w * x
          Y += w * y
          Z += w * z
          xx += w * x * x
          xy += w * x * y
          xz += w * x * z
          yy += w * y * y
          yz += w * y * z
          zz += w * z * z
          opacity += Math.min(1, w * step[1])
        }
    if (!sum) return
    X /= sum
    Y /= sum
    Z /= sum
    const center = [X, Y, Z]
    const variances = [xx / sum - X * X, yy / sum - Y * Y, zz / sum - Z * Z]
    const axis = variances.indexOf(Math.max(...variances))
    const [a, b, c] = step
    const row = [
      ...center.map((x, i) => origin[i] + (x + 0.5) * step[i]),
      (variances[0] + 1 / 12) * a * a,
      (xy / sum - X * Y) * a * b,
      (xz / sum - X * Z) * a * c,
      (variances[1] + 1 / 12) * b * b,
      (yz / sum - Y * Z) * b * c,
      (variances[2] + 1 / 12) * c * c,
      sum * a * b * c,
    ]
    const size = max.map((x, i) => x - min[i])
    // Avoid spending most of the budget in opaque cores. Give priority
    // to partially occupied bounds, while suppressing negligible wisps.
    const volume = size[0] * size[1] * size[2]
    const score =
      Math.max(...size) > 1 ? (volume * Math.min(1, opacity / 0.05)) / (1 + (8 * opacity) / volume) : 0
    queue.push({ row, score, min, max, size, axis, center })
  }
  if (budget) node([0, 0, 0], [n, n, n])
  while (queue.length < budget) {
    let best = 0
    for (let i = 1; i < queue.length; i++) if (queue[i].score > queue[best].score) best = i
    if (!queue[best].score) break
    const [{ min, max, axis, center }] = queue.splice(best, 1)
    const split = Math.max(min[axis] + 1, Math.min(max[axis] - 1, Math.round(center[axis] + 0.5)))
    const left = max.slice(),
      right = min.slice()
    left[axis] = right[axis] = split
    node(min, left)
    node(right, max)
  }
  return {
    block: 0,
    fixed,
    count: queue.length,
    rows: Float32Array.from(queue.flatMap((a) => a.row)),
    cells: Uint16Array.from(queue.flatMap((a) => a.min)),
    sizes: Uint16Array.from(queue.flatMap((a) => a.size)),
  }
}

// Fit a continuous mixture to the full extinction field. Neither the
// initialization nor the updates partition the field into voxel blocks.
export function freeFit(v, matchAdaptive = false) {
  const { n, step, origin, sigma } = v
  const rand = stream(v.seed ^ 0x123abc)
  const [dx, dy, dz] = step
  const cumulative = new Float64Array(sigma.length)
  let wet = 0,
    total = 0,
    choice = 0
  for (let i = 0; i < sigma.length; i++) {
    if (sigma[i] > 0) {
      wet++
      total += sigma[i]
      choice += 0.25 + Math.min(1, sigma[i] * dy)
    }
    cumulative[i] = choice
  }
  const count = matchAdaptive ? Math.ceil(fit(v, 4).count * fractionForComparison) : Math.ceil(wet / 36)
  if (!Number.isInteger(count) || count > wet || (wet ? count < 1 : count !== 0))
    throw Error('Invalid free mixture budget')
  const rows = new Float32Array(10 * count)
  const result = { block: matchAdaptive ? -2 : -1, rows, count }
  if (!count) return result
  const mass = total * dx * dy * dz
  for (let k = 0; k < count; k++) {
    const sample = rand() * choice
    let l = 0,
      r = cumulative.length - 1
    while (l < r) {
      const mid = (l + r) >>> 1
      if (cumulative[mid] > sample) r = mid
      else l = mid + 1
    }
    const s = 1.3 + 1.15 * rand()
    rows.set(
      [
        origin[0] + ((l % n) + rand()) * dx,
        origin[1] + ((Math.floor(l / n) % n) + rand()) * dy,
        origin[2] + (Math.floor(l / (n * n)) + rand()) * dz,
        (s * dx) ** 2,
        0,
        0,
        (s * dy) ** 2,
        0,
        (s * dz) ** 2,
        mass / count,
      ],
      10 * k,
    )
  }
  // Soft responsibility for every overlapping kernel, normalized per
  // voxel. A small variance floor keeps single-voxel lobes well posed.
  for (let pass = 0; pass < 6; pass++) {
    const estimated = reconstruct(v, result).sigma
    const ratio = cumulative
    for (let i = 0; i < sigma.length; i++) ratio[i] = estimated[i] ? sigma[i] / estimated[i] : 0
    let modeled = 0
    reconstruct(v, result, (t, indices, weights, gain) => {
      let sum = 0,
        X = 0,
        Y = 0,
        Z = 0,
        xx = 0,
        xy = 0,
        xz = 0,
        yy = 0,
        yz = 0,
        zz = 0
      for (let j = 0; j < indices.length; j++) {
        const i = indices[j],
          a = weights[j] * ratio[i]
        if (!a) continue
        const x = i % n,
          y = Math.floor(i / n) % n,
          z = Math.floor(i / (n * n))
        sum += a
        X += a * x
        Y += a * y
        Z += a * z
        xx += a * x * x
        xy += a * x * y
        xz += a * x * z
        yy += a * y * y
        yz += a * y * z
        zz += a * z * z
      }
      if (!sum) {
        rows[t + 9] = 0
        return
      }
      X /= sum
      Y /= sum
      Z /= sum
      const m = sum * gain * dx * dy * dz
      modeled += m
      rows.set(
        [
          origin[0] + (X + 0.5) * dx,
          origin[1] + (Y + 0.5) * dy,
          origin[2] + (Z + 0.5) * dz,
          (xx / sum - X * X + 0.035) * dx * dx,
          (xy / sum - X * Y) * dx * dy,
          (xz / sum - X * Z) * dx * dz,
          (yy / sum - Y * Y + 0.035) * dy * dy,
          (yz / sum - Y * Z) * dy * dz,
          (zz / sum - Z * Z + 0.035) * dz * dz,
          m,
        ],
        t,
      )
    })
    if (!modeled) throw Error('No overlap with reference field')
    for (let k = 9; k < rows.length; k += 10) rows[k] *= mass / modeled
  }
  return result
}
