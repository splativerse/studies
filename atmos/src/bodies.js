// A thermal has a center, two crosswind widths and a downwind length.
// Shear maps (along, y) to (along + slope*y, y) with unit determinant.
// Fit all overlapping kernels to extinction before doing any lighting.
function support(v, b, profile, hardness, edge = false) {
  const { n, sigma, origin, step } = v
  const [ux, uz] = v.heading

  const { x, y, z, length, width, vertical, slope } = b
  const bent = profile === 'bezier' && b.bow
  const spread = width + (bent ? Math.abs(b.flare) : 0)
  const height = vertical + (bent ? Math.abs(b.bow) * 1.1 : 0)
  const extent = length + Math.abs(slope) * vertical
  const rx = Math.hypot(ux * extent, uz * spread),
    rz = Math.hypot(uz * extent, ux * spread)
  const bounds = (i, p, r) => [
    Math.max(0, Math.ceil((p - r - origin[i]) / step[i] - 0.5)),
    Math.min(n - 1, Math.floor((p + r - origin[i]) / step[i] - 0.5)),
  ]
  const [i0, i1] = bounds(0, x, rx),
    [j0, j1] = bounds(1, y, height),
    [k0, k1] = bounds(2, z, rz)
  let norm = 0
  const indices = [],
    values = [],
    importance = []
  for (let k = k0; k <= k1; k++)
    for (let j = j0; j <= j1; j++) {
      const dy = origin[1] + (j + 0.5) * step[1] - y,
        dz = origin[2] + (k + 0.5) * step[2] - z
      for (let i = i0; i <= i1; i++) {
        const dx = origin[0] + (i + 0.5) * step[0] - x
        const u = (dx * ux + dz * uz - slope * dy) / length
        const cross = dz * ux - dx * uz - (bent ? b.flare * u : 0)
        const rise = dy - (bent ? b.bow * u * u * (1 - 0.1 * u) : 0)
        const q = u * u + (cross / width) ** 2 + (rise / vertical) ** 2
        if (q >= 1) continue
        const value =
          profile === 'compact'
            ? (1 - q ** (hardness / 2)) ** 2
            : Math.exp(-4.5 * q) * (bent ? 1 + b.gradient * u : 1)
        const index = i + n * (j + n * k)
        const sensitivity = edge ? 1 / (1 + sigma[index] * 250) : 1
        indices.push(index)
        values.push(value)
        importance.push(value * sensitivity)
        norm += value * value * sensitivity
      }
    }
  if (norm > 1e-10)
    return {
      b,
      indices: Uint32Array.from(indices),
      values: Float32Array.from(values),
      importance: Float32Array.from(importance),
      norm,
      weight: 0,
    }
}
export function projectBodies(v, profile = 'compact', hardness = 2, rounds = 4) {
  const { sigma } = v
  const predicted = new Float32Array(sigma.length)
  const candidates = v.bodies.slice()
  if (profile === 'bezier') {
    // Jointly solve for a straight and a bent candidate on each rib.
    for (const b of v.bodies) if (b.bow) candidates.push({ ...b, bow: 0, flare: 0, gradient: 0 })
  }
  const bodies = candidates.map((b) => support(v, b, profile, hardness)).filter(Boolean)
  // Nonnegative coordinate descent. Each update accounts for the extinction
  // already supplied by every other body. No independently composited slabs.
  for (let pass = 0; pass < rounds; pass++) {
    for (let k = 0; k < bodies.length; k++) {
      const body = bodies[pass % 2 ? bodies.length - 1 - k : k]
      const { indices, values, norm, weight } = body
      let dot = 0
      for (let i = 0; i < indices.length; i++)
        dot += body.importance[i] * (sigma[indices[i]] - predicted[indices[i]])
      const next = Math.max(0, weight + dot / norm)
      for (let i = 0; i < indices.length; i++) predicted[indices[i]] += values[i] * (next - weight)
      body.weight = next
    }
  }
  let ref = 0,
    actual = 0
  for (let i = 0; i < sigma.length; i++) {
    predicted[i] = Math.max(0, predicted[i])
    ref += sigma[i]
    actual += predicted[i]
  }
  const gain = actual ? ref / actual : 0
  for (let i = 0; i < predicted.length; i++) predicted[i] *= gain
  return {
    ...v,
    lighting: undefined,
    inside: undefined,
    lamp: undefined,
    proxy: undefined,
    sigma: predicted,
    profile,
    hardness,
    fitted: bodies.map(({ b, weight }) => ({ ...b, weight: weight * gain })),
  }
}

// A point-source probe. Compute the optical depth from one fixed location
// outward in each octant using a first-order short-characteristics sweep.
export function interior(v, source) {
  const { n, step, sigma } = v
  const tau = new Float32Array(sigma.length)
  const strides = [1, n, n * n]
  for (let oct = 0; oct < 8; oct++) {
    const sign = strides.map((_, a) => (oct & (1 << a) ? -1 : 1))
    const start = source.map((x, a) => x + (sign[a] < 0 ? -1 : 0))
    for (let z = start[2]; z >= 0 && z < n; z += sign[2])
      for (let y = start[1]; y >= 0 && y < n; y += sign[1])
        for (let x = start[0]; x >= 0 && x < n; x += sign[0]) {
          const i = x + n * (y + n * z),
            a = Math.abs(x - source[0]),
            b = Math.abs(y - source[1]),
            c = Math.abs(z - source[2])
          const count = a + b + c
          if (!count) continue
          const incoming =
            ((a ? tau[i - sign[0]] * a : 0) +
              (b ? tau[i - sign[1] * n] * b : 0) +
              (c ? tau[i - sign[2] * n * n] * c : 0)) /
            count
          tau[i] =
            incoming +
            (sigma[i] * Math.sqrt((a * step[0]) ** 2 + (b * step[1]) ** 2 + (c * step[2]) ** 2)) / count
        }
  }
  const scatter = new Float32Array(sigma.length)
  const scale = 0.22 * Math.max(...v.extent)
  for (let i = 0; i < sigma.length; i++) {
    const r2 =
      (((i % n) - source[0]) * step[0]) ** 2 +
      (((Math.floor(i / n) % n) - source[1]) * step[1]) ** 2 +
      ((Math.floor(i / (n * n)) - source[2]) * step[2]) ** 2
    scatter[i] =
      0.024 +
      (2 * Math.exp(-tau[i]) + 1.7 * Math.exp(-tau[i] * 0.14) + 2.45 * Math.exp(-tau[i] * 0.014)) /
        (1 + r2 / (scale * scale))
  }
  return { scatter, tau, flux: 1, sun: 45, warmth: 0.45 }
}

// Residual matching pursuit. Quantize the signed correction amplitudes
// with progressively coarser steps at smaller spatial scales. There are
// no fixed spatial tiles. Centers follow peaks of the current residual.
export function refine(v, base, quality = 70) {
  if (!Number.isFinite(quality) || quality < 0 || quality > 100) throw Error('Invalid quality')
  const { n, sigma, origin, step } = v,
    nn = n * n
  const predicted = base.sigma.slice(),
    fitted = base.fitted.slice(),
    bands = []
  let peak = 0
  for (let i = 0; i < sigma.length; i++) peak = Math.max(peak, sigma[i])
  const unit = peak * 2 ** (-2 - quality / 18)
  const radius = Math.cbrt(step[0] * step[1] * step[2]) * n
  const slope = v.bodies[0]?.slope || 0
  for (const [size, penalty] of [
    [0.058, 1],
    [0.032, 2],
    [0.017, 4],
  ]) {
    const delta = unit * penalty
    const candidates = []
    const err = (i) => Math.abs(sigma[i] - predicted[i])
    for (let z = 1; z < n - 1; z++)
      for (let y = 1; y < n - 1; y++)
        for (let x = 1; x < n - 1; x++) {
          const i = x + n * y + nn * z,
            score = err(i)
          if (
            score <= delta ||
            score <= err(i - 1) ||
            score < err(i + 1) ||
            score <= err(i - n) ||
            score < err(i + n) ||
            score <= err(i - nn) ||
            score < err(i + nn)
          )
            continue
          candidates.push({ x, y, z, score, i })
        }
    candidates.sort((a, b) => b.score - a.score)
    const start = fitted.length
    for (const { x, y, z, i, score } of candidates) {
      if (err(i) < Math.max(delta, 0.55 * score)) continue
      const r = radius * size
      const b = {
        x: origin[0] + (x + 0.5) * step[0],
        y: origin[1] + (y + 0.5) * step[1],
        z: origin[2] + (z + 0.5) * step[2],
        length: Math.max(r * (1 + 0.45 * Math.abs(slope)), step[0] * 1.25),
        width: Math.max(r, step[2] * 1.25),
        vertical: Math.max(r, step[1] * 1.25),
        slope,
      }
      const patch = support(v, b, base.profile, base.hardness, true)
      if (!patch) continue
      const { indices, values, norm } = patch
      let dot = 0
      for (let j = 0; j < indices.length; j++)
        dot += patch.importance[j] * (sigma[indices[j]] - predicted[indices[j]])
      const code = Math.round(dot / (norm * delta))
      if (!code) continue
      const amplitude = code * delta
      for (let j = 0; j < indices.length; j++) predicted[indices[j]] += amplitude * values[j]
      fitted.push({ ...b, weight: amplitude, code })
    }
    bands.push({ size, delta, start, count: fitted.length - start })
  }
  let total = 0,
    actual = 0
  for (let i = 0; i < predicted.length; i++) {
    predicted[i] = Math.max(0, predicted[i])
    actual += predicted[i]
    total += sigma[i]
  }
  const gain = actual ? total / actual : 1
  for (let i = 0; i < predicted.length; i++) predicted[i] *= gain
  return {
    ...base,
    refined: undefined,
    quality,
    bands,
    gain,
    fitted,
    sigma: predicted,
    inside: undefined,
    lamp: undefined,
    lighting: undefined,
  }
}
