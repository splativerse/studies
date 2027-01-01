// Geometric screen for one isolated depression on a level host. Only the
// raster and its scale enter here. No catalogue, material or edit metadata.
function median(a) {
  a.sort((x, y) => x - y)
  return a[Math.floor(a.length / 2)]
}

export function readRim(field, n, dxM, dyM) {
  const unknown = { status: 'unknown' }
  if (
    !Number.isInteger(n) ||
    n < 17 ||
    field?.length !== n * n ||
    ![dxM, dyM].every((v) => Number.isFinite(v) && v > 0) ||
    !field.every(Number.isFinite)
  )
    return unknown
  const border = []
  for (let i = 0; i < n; i++)
    border.push(field[i], field[(n - 1) * n + i], field[i * n], field[i * n + n - 1])
  const datum = median(border)
  let min = datum
  for (const h of field) min = Math.min(min, h)
  const depth = datum - min
  if (depth <= 0 || border.some((h) => Math.abs(h - datum) > depth * 0.05)) return unknown
  let weight = 0,
    x = 0,
    y = 0
  for (let i = 0; i < field.length; i++) {
    const w = Math.max(0, datum - field[i] - depth * 0.25)
    weight += w
    x += w * (i % n)
    y += w * Math.floor(i / n)
  }
  if (!weight) return unknown
  x /= weight
  y /= weight
  const step = Math.min(dxM, dyM)
  const crests = [],
    widths = []
  for (let j = 0; j < 64; j++) {
    const angle = (j * Math.PI) / 32
    const ux = (Math.cos(angle) * step) / dxM,
      uy = (Math.sin(angle) * step) / dyM
    const profile = []
    let peak = 0
    for (let k = 0; k < 2 * n; k++) {
      const a = x + k * ux,
        b = y + k * uy
      if (a < 0 || b < 0 || a >= n - 1 || b >= n - 1) break
      const i = Math.floor(a) + n * Math.floor(b)
      const u = a % 1,
        v = b % 1
      const h =
        (1 - v) * ((1 - u) * field[i] + u * field[i + 1]) +
        v * ((1 - u) * field[i + n] + u * field[i + n + 1]) -
        datum
      if (h > profile[peak]) peak = k
      profile.push(h)
    }
    if (peak < 5 || profile[peak] < depth * 0.08) continue
    let l = peak,
      r = peak
    while (l > 0 && profile[l] > profile[peak] * 0.5) l--
    while (r < profile.length - 1 && profile[r] > profile[peak] * 0.5) r++
    if (l === 0 || r === profile.length - 1) continue
    widths.push((r - l) * step)
    crests.push(peak * step)
  }
  if (crests.length < 56) return unknown
  const radius = median(crests)
  if (crests.filter((d) => Math.abs(d - radius) > 0.15 * radius).length > 6) return unknown
  return {
    status: 'measured',
    centrePx: [x, y],
    diameterM: 2 * radius,
    halfHeightWidthM: median(widths),
    supportedSpokes: crests.length,
    origin: 'unknown',
  }
}
