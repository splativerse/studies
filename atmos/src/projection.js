// Pressure projection on the sphere. FFT only in the periodic coordinate.
// Latitude uses normalized associated Legendre functions on the Atmos nodes.
import { width as W, height as H } from './flow-grid.js'

const row = () => new Float64Array(W)
const sin = row(),
  cos = row(),
  reversed = new Int32Array(W)
for (let i = 0; i < W; i++) {
  sin[i] = Math.sin((2 * Math.PI * i) / W)
  cos[i] = Math.cos((2 * Math.PI * i) / W)
  reversed[i] = (reversed[i >> 1] >> 1) | ((i & 1) * (W >> 1))
}
function fft(r, i, inverse = false) {
  for (let j = 0; j < W; j++) {
    const k = reversed[j]
    if (k <= j) continue
    const a = r[j],
      b = i[j]
    r[j] = r[k]
    i[j] = i[k]
    r[k] = a
    i[k] = b
  }
  for (let h = 1; h < W; h *= 2) {
    for (let a = 0; a < W; a += 2 * h) {
      for (let j = a, k = 0; j < a + h; j++, k += W / (2 * h)) {
        const b = j + h,
          c = cos[k],
          s = inverse ? sin[k] : -sin[k]
        const x = r[b] * c - i[b] * s,
          y = r[b] * s + i[b] * c
        r[b] = r[j] - x
        i[b] = i[j] - y
        r[j] += x
        i[j] += y
      }
    }
  }
  if (inverse)
    for (let j = 0; j < W; j++) {
      r[j] /= W
      i[j] /= W
    }
}

// Clenshaw-Curtis integration over sin(latitude), normalized to unit area.
// At fixed order, products of degree <=32 vector harmonics fit degree 64.
const n = H - 1
export const weights = Float64Array.from({ length: H }, (_, j) => {
  if (!j || j === n) return 0.5 / (n * n - 1)
  let w = 1 - Math.cos(Math.PI * j) / (n * n - 1)
  for (let k = 1; k < n / 2; k++) w -= (2 * Math.cos((2 * Math.PI * j * k) / n)) / (4 * k * k - 1)
  return w / n
})
const lat = Float64Array.from(weights, (_, j) => -Math.cos((Math.PI * j) / n))
const radius = lat.map((y) => Math.sqrt(1 - y * y))

// D = north derivative, Q = east derivative without i, both divided by
// sqrt(l(l+1)). Propagate the derivative and quotient alongside P to avoid
// division by cos(latitude) at either pole.
function basis(limit, viscosity) {
  const modes = []
  for (let m = 0; m <= limit; m++) {
    const group = []
    for (let l = Math.max(1, m); l <= limit; l++) {
      const lambda = l * (l + 1)
      group.push({
        d: new Float64Array(H),
        q: new Float64Array(H),
        decay: Math.exp(-viscosity * (lambda - 2)),
      })
    }
    modes.push(group)
    for (let j = 0; j < H; j++) {
      const y = lat[j],
        r = radius[j]
      let p = 1,
        d = 0,
        q = 0
      for (let k = 1; k <= m; k++) {
        const f = Math.sqrt((2 * k + 1) / (2 * k))
        q = k * f * p
        d = f * (r * d - y * p)
        p *= f * r
      }
      let p0 = 0,
        d0 = 0,
        q0 = 0
      for (let l = m; l <= limit; l++) {
        if (l) {
          const t = group[l - Math.max(1, m)],
            norm = Math.sqrt(l * (l + 1))
          t.d[j] = d / norm
          t.q[j] = q / norm
        }
        const a = Math.sqrt(((2 * l + 1) * (2 * l + 3)) / ((l + 1) ** 2 - m * m))
        const b = l ? Math.sqrt(((2 * l + 3) * (l * l - m * m)) / ((2 * l - 1) * ((l + 1) ** 2 - m * m))) : 0
        const next = a * y * p - b * p0,
          dd = a * (r * p + y * d) - b * d0,
          qq = a * y * q - b * q0
        p0 = p
        d0 = d
        q0 = q
        p = next
        d = dd
        q = qq
      }
    }
  }
  return modes
}

export function projector({ project = true, strength = 1, limit = 32, viscosity = 0.00012 } = {}) {
  if (!Number.isInteger(limit) || limit < 1 || 2 * limit > n || !Number.isFinite(viscosity) || viscosity < 0)
    throw Error('Invalid spectral resolution or viscosity')
  if (!Number.isFinite(strength) || strength < 0 || strength > 1) throw Error('Invalid projection strength')
  const keep = 1 - strength
  const modes = basis(limit, viscosity)
  const grid = () => Array.from({ length: H }, row)
  const er = grid(),
    ei = grid(),
    nr = grid(),
    ni = grid()
  const work = new Float64Array(4 * H)
  return function apply(raw) {
    for (let j = 0; j < H; j++) {
      ei[j].fill(0)
      ni[j].fill(0)
      for (let i = 0; i < W; i++) {
        const k = 5 * (j * W + i)
        er[j][i] = cos[i] * raw[k + 2] - sin[i] * raw[k]
        nr[j][i] = radius[j] * raw[k + 1] - lat[j] * (cos[i] * raw[k] + sin[i] * raw[k + 2])
      }
      fft(er[j], ei[j])
      fft(nr[j], ni[j])
    }
    for (let m = 0; m <= limit; m++) {
      work.fill(0)
      for (const { d, q, decay } of modes[m]) {
        // The two orthonormal families are rotated gradients (D,-iQ)
        // and gradients (iQ,D). Pressure cancels the gradient component.
        let tr = 0,
          ti = 0,
          gr = 0,
          gi = 0
        for (let j = 0; j < H; j++) {
          const a = weights[j] * d[j],
            b = weights[j] * q[j]
          tr += a * er[j][m] - b * ni[j][m]
          ti += a * ei[j][m] + b * nr[j][m]
          if (!project) {
            gr += b * ei[j][m] + a * nr[j][m]
            gi += a * ni[j][m] - b * er[j][m]
          }
        }
        for (let j = 0; j < H; j++) {
          const a = d[j] * decay,
            b = q[j] * decay
          work[4 * j] += a * tr - b * gi
          work[4 * j + 1] += a * ti + b * gr
          work[4 * j + 2] += b * ti + a * gr
          work[4 * j + 3] += a * gi - b * tr
        }
      }
      for (let j = 0; j < H; j++) {
        er[j][m] = work[4 * j]
        ei[j][m] = work[4 * j + 1]
        nr[j][m] = work[4 * j + 2]
        ni[j][m] = work[4 * j + 3]
      }
    }
    function invert(r, i) {
      r.fill(0, limit + 1, W - limit)
      i.fill(0, limit + 1, W - limit)
      for (let m = 1; m <= limit; m++) {
        r[W - m] = r[m]
        i[W - m] = -i[m]
      }
      fft(r, i, true)
    }
    for (let j = 0; j < H; j++) {
      invert(er[j], ei[j])
      invert(nr[j], ni[j])
      for (let i = 0; i < W; i++) {
        const k = 5 * (j * W + i),
          e = er[j][i],
          v = nr[j][i]
        raw[k] = keep * raw[k] + strength * (-sin[i] * e - lat[j] * cos[i] * v)
        raw[k + 1] = keep * raw[k + 1] + strength * radius[j] * v
        raw[k + 2] = keep * raw[k + 2] + strength * (cos[i] * e - lat[j] * sin[i] * v)
        // One physical vector per pole, repeated for bilinear sampling.
        if ((!j || j === n) && i) for (let c = 0; c < 3; c++) raw[k + c] = raw[k - 5 * i + c]
      }
    }
  }
}
