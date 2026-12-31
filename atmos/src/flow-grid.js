// Body coordinates, physical units and shared spherical grid sampling.
const { sin, cos, PI, sqrt } = Math
export const width = 128,
  height = 65,
  seconds = 10800,
  radiusM = 6371000
export const channels = [
  'vxMS',
  'vyMS',
  'vzMS',
  'tempC',
  'rhPct',
  'convergenceS',
  'liftKm',
  'shearMSKm',
  'front',
]
export const stride = channels.length
export const count = width * height,
  step = (2 * Math.PI) / width
export const gridPoint = (i) => points.subarray(3 * i, 3 * i + 3)
export { read as sampleGrid }
export const points = new Float64Array(count * 3)
for (let j = 0; j < height; j++) {
  const y = sin(j * step - PI / 2),
    r = sqrt(1 - y * y)
  for (let i = 0; i < width; i++) points.set([cos(i * step) * r, y, sin(i * step) * r], (j * width + i) * 3)
}

// Periodic longitude, explicit pole rows. Direction need not have unit length.
function read(data, n, x, y, z, out) {
  const u = Math.atan2(z, x) / step + width
  const v = Math.atan2(y, sqrt(x * x + z * z)) / step + (height - 1) / 2
  const i = Math.floor(u),
    j = Math.min(height - 2, Math.max(0, Math.floor(v)))
  const a = (j * width + (i % width)) * n,
    b = (j * width + ((i + 1) % width)) * n
  const du = u - i,
    dv = v - j,
    row = n * width
  for (let k = 0; k < n; k++)
    out[k] =
      (1 - dv) * ((1 - du) * data[a + k] + du * data[b + k]) +
      dv * ((1 - du) * data[a + row + k] + du * data[b + row + k])
  return out
}

export function sample(field, x, y, z, out = new Float64Array(stride)) {
  const norm = x * x + y * y + z * z
  if (!(norm > 0) || !Number.isFinite(norm)) throw Error('Expected a direction')
  read(field.data, stride, x, y, z, out)
  // Interpolating neighbouring tangent vectors introduces a radial component.
  const dot = (out[0] * x + out[1] * y + out[2] * z) / norm
  out[0] -= x * dot
  out[1] -= y * dot
  out[2] -= z * dot
  return out
}

// Follow a snapshot of the lower wind with a midpoint step. The caller
// provides the tangent sample at (x,y,z) in scratch. Negative h traces upwind.
// h converts metres per second to radii travelled during the step.
export function windStep(field, x, y, z, h, scratch) {
  sample(field, x + 0.5 * h * scratch[0], y + 0.5 * h * scratch[1], z + 0.5 * h * scratch[2], scratch)
  x += h * scratch[0]
  y += h * scratch[1]
  z += h * scratch[2]
  const inv = 1 / sqrt(x * x + y * y + z * z)
  scratch[0] = x * inv
  scratch[1] = y * inv
  scratch[2] = z * inv
}
