// Sample a wrapped bed of overlapping, chipped plates in deposition order.
// Index the footprints once so the shader visits only nearby shards.
export const plateStyles = {
  none: 'Original surface',
  ledges: 'Broad ledges',
  flakes: 'Thin overlapping flakes',
  slabs: 'Broken slabs',
}

export function plateField({ plates: style, plateDensity: density = 1, rounding = 0, cleavage = 0.5 }, rng) {
  const ledges = style === 'ledges',
    flakes = style === 'flakes'
  const strike = rng() * Math.PI
  const grid = 12
  const bins = Array.from({ length: grid * grid }, () => [])
  const mod = (v) => ((v % grid) + grid) % grid
  const stacks = Math.round((ledges ? 11 : flakes ? 65 : 24) * density ** 2)
  for (let i = 0; i < stacks; i++) {
    const count = ledges ? 3 : flakes ? 4 : 1
    const angle = strike + (rng() - 0.5) * (ledges ? 0.35 : flakes ? 1.5 : Math.PI)
    const span = ((ledges ? 0.29 : flakes ? 0.106 : 0.18) * (0.63 + 0.67 * rng())) / density
    const breadth = span * (ledges ? 0.42 : flakes ? 0.28 : 0.64) * (0.75 + 0.45 * rng())
    const ox = rng(),
      oy = rng()
    const tint = rng() - 0.5
    for (let j = 0; j < count; j++) {
      const a = angle + 0.17 * (rng() - 0.5),
        c = Math.cos(a),
        s = Math.sin(a)
      const shift = j * breadth * (0.49 + 0.38 * rng())
      const x = ox - s * shift,
        y = oy + c * shift
      const w = span * (0.85 + 0.15 * rng()),
        h = breadth * (0.82 + 0.18 * rng())
      // Include the worst skew, tilt and chipped rim in the bin bounds.
      const r = 1.6 * Math.hypot(w, h)
      const stone = {
        c,
        s,
        w,
        h,
        tilt: (rng() - 0.5) * 0.28,
        cut: 0.86 + 0.48 * rng(),
        skew: (rng() - 0.5) * 0.45,
        tint: 0.76 * tint + 0.36 * (rng() - 0.5),
        level: 0.54 + 0.13 * rng() + (0.14 * j) / count,
      }
      for (let by = Math.floor((y - r) * grid); by <= Math.floor((y + r) * grid); by++)
        for (let bx = Math.floor((x - r) * grid); bx <= Math.floor((x + r) * grid); bx++) {
          const dx = mod(bx),
            dy = mod(by)
          bins[dy * grid + dx].push({ ...stone, x: x + (dx - bx) / grid, y: y + (dy - by) / grid })
        }
    }
  }
  const result = {}
  return (x, y, detail, grit) => {
    x -= Math.floor(x)
    y -= Math.floor(y)
    const bin = bins[Math.floor(y * grid) * grid + Math.floor(x * grid)]
    let layers = 0
    for (const p of bin) {
      const dx = x - p.x,
        dy = y - p.y
      const u = (dx * p.c + dy * p.s) / p.w,
        v = (dy * p.c - dx * p.s) / p.h
      const a = Math.abs(u + p.skew * v),
        b = Math.abs(v - p.tilt * u)
      const edge = Math.min(1 - a, 1 - b, p.cut - a - 0.53 * b) + 0.13 * detail + 0.085 * grit
      if (edge <= 0) continue
      layers++
      const rim = Math.min(1, (edge * (flakes ? 5 : 9)) / (1 + 2 * rounding))
      const lip = 1 - rim
      result.blend = Math.min(1, edge * 24) * Math.min(1, 0.62 + cleavage * 0.9)
      result.height =
        p.level +
        (0.03 + 0.058 * cleavage) * Math.min(3, layers - 1) +
        0.075 * v +
        0.04 * u -
        0.18 * lip +
        0.024 * grit
      result.tone = p.tint + 0.16 * lip + 0.13 * detail + 0.14 * grit + 0.034 * Math.cos(25 * v + 3 * detail)
      result.rough = 0.19 * lip + 0.09 * grit - 0.09
    }
    return layers ? result : null
  }
}
