import { locate, pages } from './cube.js'

// Search the actual body, independent of the camera. The fixed budget also
// bounds work on dry worlds, submerged crust and small isolated lakes.
export function landmarks(source) {
  // Eight tiles across, aiming for an 86 km window near the face centre.
  const widthM = (8 * Math.PI * source.radiusM) / (2 * pages)
  const level = Math.max(0, Math.min(12, Math.round(Math.log2(86000 / widthM))))
  const unit = (v) => {
    const r = Math.hypot(...v)
    return v.map((q) => q / r)
  }
  let peak = -Infinity,
    ridge,
    coast,
    steep = 0
  for (let i = 0; i < 3072; i++) {
    const y = 1 - (i + 0.5) / 1536,
      r = Math.sqrt(1 - y * y),
      a = i * 2.39996323
    const p = [r * Math.cos(a), y, r * Math.sin(a)]
    const h = source.ground(p)
    if (h > peak) {
      peak = h
      ridge = p
    }
    const q = unit([p[0] - 0.052 * Math.sin(a), y, p[2] + 0.052 * Math.cos(a)])
    const other = source.ground(q)
    const landward = h > 0
    if (landward === other > 0 || Math.max(h, other) <= steep) continue
    steep = Math.max(h, other)
    let land = h > 0 ? p : q,
      sea = h > 0 ? q : p
    for (let j = 0; j < 20; j++) {
      const m = unit(land.map((v, k) => v + sea[k]))
      if (source.ground(m) > 0) land = m
      else sea = m
    }
    coast = locate(land)
  }
  return {
    ridge: { ...locate(ridge), level: level + 1 },
    coast: coast && { ...coast, level },
    shore: coast && { ...coast, level: 0 },
  }
}
