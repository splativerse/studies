import { pages, span, direction } from './cube.js'

export const cols = 8,
  rows = 6
export const sites = {
  coast: { face: 4, x: 29555.7, z: 32768.5, level: 10 },
  ridge: { face: 4, x: 30412, z: 24966, level: 9 },
  seam: { face: 2, x: pages, z: 22634, level: 10, fold: true },
  shore: { face: 4, x: 29555.7, z: 32768.5, level: 0 },
}

// The plate reconstruction moves the coast. Use its own reference
// windows while retaining the original Orbis addresses for old planets.
export const plateSites = {
  coast: { ...sites.coast, x: 30848, z: 38544 },
  ridge: { ...sites.ridge, x: 30150, z: 35600 },
  seam: { ...sites.seam, z: 26496 },
  shore: { ...sites.shore, x: 30848.5, z: 38529.5 },
}

// Snap to complete parents. On the +Y / +X test strip the right half
// uses the neighbour's real tile addresses, turned a quarter rotation.
export function windowFor(site, level) {
  const scale = 2 ** level,
    n = pages / scale
  const start = (v, length) =>
    Math.max(0, Math.min(n - length, 2 * Math.floor((v / scale - length / 2 + 1) / 2)))
  const left = site.fold ? n - cols / 2 : start(site.x, cols)
  const top = start(site.z, rows)
  function position(u, v) {
    const x = left + u * cols,
      z = top + v * rows
    return x > n ? direction(0, n - z, x - n, n) : direction(site.face, x, z, n)
  }
  return { left, top, scale, n, position, site, level }
}

function mosaic(source, view, step) {
  const { left, top, n, level, site } = view
  const w = (cols * span) / step,
    h = (rows * span) / step
  const data = new Float32Array((w + 1) * (h + 1)).fill(NaN)
  let edgeError = 0
  for (let j = 0; j < rows; j += step)
    for (let i = 0; i < cols; i += step) {
      const x = left + i,
        z = top + j,
        turned = x >= n
      const tile = source.tile(
        turned ? 0 : site.face,
        (turned ? n - z - step : x) / step,
        (turned ? x - n : z) / step,
        level + (step === 2 ? 1 : 0),
        null,
      )
      for (let b = 0; b <= span; b++)
        for (let a = 0; a <= span; a++) {
          const v = tile.heightM[turned ? a * (span + 1) + span - b : b * (span + 1) + a]
          const k = ((j * span) / step + b) * (w + 1) + (i * span) / step + a
          if (!Number.isNaN(data[k])) edgeError = Math.max(edgeError, Math.abs(v - data[k]))
          data[k] = v
        }
    }
  return { w, h, data, edgeError }
}

export function review(source, view) {
  const fine = mosaic(source, view, 1),
    parent = mosaic(source, view, 2)
  let low = Infinity,
    high = -Infinity,
    parentError = 0,
    maxDelta = 0,
    wet = 0
  const delta = new Float32Array(fine.data.length)
  const pitch = parent.w + 1
  for (let y = 0; y <= fine.h; y++)
    for (let x = 0; x <= fine.w; x++) {
      const k = y * (fine.w + 1) + x,
        v = fine.data[k]
      low = Math.min(low, v)
      high = Math.max(high, v)
      wet += v <= 0
      const p = (y >> 1) * pitch + (x >> 1)
      const mean = (i) => (x & 1 ? (parent.data[i] + parent.data[i + 1]) / 2 : parent.data[i])
      const distance = v - (y & 1 ? (mean(p) + mean(p + pitch)) / 2 : mean(p))
      if (!(x & 1) && !(y & 1)) parentError = Math.max(parentError, Math.abs(distance))
      delta[k] = distance
      maxDelta = Math.max(maxDelta, Math.abs(distance))
    }
  const right = view.position(1, 0.5)
  const widthM =
    source.radiusM * 2 * Math.asin(Math.hypot(...view.position(0, 0.5).map((q, i) => q - right[i])) / 2)
  return {
    fine,
    parent,
    delta,
    low,
    high,
    wet: wet / fine.data.length,
    widthM,
    parentError,
    maxDelta,
    edgeError: Math.max(fine.edgeError, parent.edgeError),
  }
}

// Compare the three stages of the same geological section, before the
// tile's datum clamp, river incision and fine surface detail.
export function impactSection(sample, view, v, width) {
  const before = [],
    worn = [],
    fresh = []
  for (let i = 0; i <= width; i++) {
    const s = sample(view.position(i / width, v))
    before.push(s.hostM + s.preImpactM)
    fresh.push(s.hostM + s.preImpactM + s.strikeM)
    worn.push(s.hostM + s.impactM)
  }
  return [before, worn, fresh]
}
