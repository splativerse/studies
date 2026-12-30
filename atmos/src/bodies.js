// A thermal has a center, two crosswind widths and a downwind length.
// Shear maps (along, y) to (along + slope*y, y) with unit determinant.
// Fit all overlapping kernels to extinction before doing any lighting.
function support(v, b, profile, hardness, edge = 'uniform') {
  const { n, sigma, origin, step } = v
  const [ux, uz] = v.heading

  const { x, y, z, length, width, vertical, slope } = b
  const bent = profile === 'bezier' && b.bow
  const pitch = b.pitch ?? 0
  const cubic = b.cubic ?? -0.1 * (b.bow ?? 0)
  const spread = width + (bent ? Math.abs(b.flare) : 0)
  const height = vertical + (bent ? Math.abs(pitch) + Math.abs(b.bow) + Math.abs(cubic) : 0)
  const extent = length + Math.abs(slope) * height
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
        const rise = dy - (bent ? u * (pitch + u * (b.bow + u * cubic)) : 0)
        const q = u * u + (cross / width) ** 2 + (rise / vertical) ** 2
        if (q >= 1) continue
        const value =
          profile === 'compact'
            ? (1 - q ** (hardness / 2)) ** 2
            : Math.exp(-4.5 * q) * (bent ? 1 + b.gradient * u : 1)
        const index = i + n * (j + n * k)
        // Penalize leaks into clear air, where a small error can still
        // make an opaque halo over a long light path.
        const sensitivity =
          edge === 'rim'
            ? 1 + 5 / (1 + sigma[index] * 6000)
            : edge === 'detail'
              ? 1 / (1 + sigma[index] * 250)
              : 1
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
// Refit a shorter stretch of a curved rib about u = center + scale*t.
// The child can move off the old centerline to follow an unresolved lobe.
function segment(b, center, scale) {
  const cubic = b.cubic ?? -0.1 * (b.bow ?? 0)
  return {
    pitch: scale * ((b.pitch ?? 0) + 2 * b.bow * center + 3 * cubic * center ** 2),
    bow: scale ** 2 * (b.bow + 3 * cubic * center),
    cubic: scale ** 3 * cubic,
    flare: scale * b.flare,
    gradient: Math.max(-1, Math.min(1, (scale * b.gradient) / (1 + b.gradient * center))),
  }
}

function update(body, sigma, predicted) {
  const { indices, values, norm, weight, importance } = body
  let dot = 0
  for (let i = 0; i < indices.length; i++) dot += importance[i] * (sigma[indices[i]] - predicted[indices[i]])
  const next = Math.max(0, weight + dot / norm)
  for (let i = 0; i < indices.length; i++) predicted[indices[i]] += values[i] * (next - weight)
  body.weight = next
}

// Split in each parent's moving coordinates. The octants only collect
// moments. Child supports overlap freely and never clip to the partition.
function subdivide(v, bodies, predicted, budget) {
  const {
    sigma,
    n,
    step,
    origin,
    heading: [ux, uz],
  } = v
  const proposals = []
  for (const { b, indices } of bodies) {
    if (indices.length < 20) continue
    const regions = Array.from({ length: 8 }, () => ({ mass: 0, a: 0, c: 0, y: 0, aa: 0, cc: 0, yy: 0 }))
    for (const i of indices) {
      const diff = sigma[i] - predicted[i]
      if (diff <= 0) continue
      const dx = origin[0] + ((i % n) + 0.5) * step[0] - b.x
      const dy = origin[1] + ((Math.floor(i / n) % n) + 0.5) * step[1] - b.y
      const dz = origin[2] + (Math.floor(i / (n * n)) + 0.5) * step[2] - b.z
      const a = dx * ux + dz * uz - b.slope * dy,
        u = a / b.length
      const c = dz * ux - dx * uz - (b.flare ?? 0) * u
      const y = dy - (b.bow ? b.bow * u * u * (1 - 0.1 * u) : 0)
      const r = regions[(a > 0 ? 1 : 0) + (c > 0 ? 2 : 0) + (y > 0 ? 4 : 0)]
      const w = diff * diff
      r.mass += w
      r.a += a * w
      r.c += c * w
      r.y += y * w
      r.aa += a * a * w
      r.cc += c * c * w
      r.yy += y * y * w
    }
    for (const r of regions) if (r.mass > 0) proposals.push({ r, b })
  }
  proposals.sort((a, b) => b.r.mass - a.r.mass)
  const size = (second, mean, limit, floor) =>
    Math.max(floor, Math.min(limit * 0.68, 4.2 * Math.sqrt(Math.max(0, second - mean * mean))))
  const along = 1.6 * Math.hypot(ux * step[0], uz * step[2])
  const across = 1.6 * Math.hypot(uz * step[0], ux * step[2])
  for (const { r, b } of proposals) {
    if (!budget) break
    const a = r.a / r.mass,
      c = r.c / r.mass,
      y = r.y / r.mass
    const u = a / b.length
    const dy = y + (b.bow ? b.bow * u * u * (1 - 0.1 * u) : 0)
    const cross = c + (b.flare ?? 0) * u
    const length = size(r.aa / r.mass, a, b.length, along)
    const child = {
      x: b.x + ux * (a + b.slope * dy) - uz * cross,
      y: b.y + dy,
      z: b.z + uz * (a + b.slope * dy) + ux * cross,
      length,
      width: size(r.cc / r.mass, c, b.width, across),
      vertical: size(r.yy / r.mass, y, b.vertical, 1.6 * step[1]),
      slope: b.slope,
      ...(b.bow ? segment(b, u, length / b.length) : {}),
      subdivision: true,
    }
    const body = support(v, child, 'bezier', 2, 'rim')
    if (!body) continue
    update(body, sigma, predicted)
    if (body.weight > 0) {
      bodies.push(body)
      budget--
    }
  }
}

export function projectBodies(v, profile = 'compact', hardness = 2, rounds = 4, subdivision = 0.5) {
  if (![0, 0.5, 1, 2].includes(subdivision)) throw Error('Invalid subdivision budget')
  if (profile !== 'bezier') subdivision = 0
  const { sigma } = v
  const predicted = new Float32Array(sigma.length)
  // The original lobes overlap broadly. Tighten the coarse supports
  // when smaller bodies can fill gaps, preserving the rib centerlines.
  const candidates = v.bodies.map((b) =>
    subdivision
      ? {
          ...b,
          width: b.width * 0.78,
          vertical: b.vertical * 0.78,
          length: b.bow ? b.length : b.length * 0.78,
        }
      : b,
  )
  if (profile === 'bezier') {
    // Jointly solve for a straight and a bent candidate on each rib.
    for (const b of candidates.slice()) if (b.bow) candidates.push({ ...b, bow: 0, flare: 0, gradient: 0 })
  }
  const bodies = candidates
    .map((b) => support(v, b, profile, hardness, subdivision ? 'rim' : 'uniform'))
    .filter(Boolean)
  // Nonnegative coordinate descent. Each update accounts for the extinction
  // already supplied by every other body. No independently composited slabs.
  for (let pass = 0; pass < rounds; pass++) {
    for (let k = 0; k < bodies.length; k++) {
      const body = bodies[pass % 2 ? bodies.length - 1 - k : k]
      update(body, sigma, predicted)
    }
    if (subdivision && pass === Math.floor((rounds - 1) / 2))
      subdivide(v, bodies, predicted, Math.floor(subdivision * bodies.length))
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
    subdivision,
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
      const patch = support(v, b, base.profile, base.hardness, 'detail')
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
