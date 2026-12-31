import { clamp, random } from './surface.js'

export const litterStyles = {
  scatter: 'Loose scatter',
  pockets: 'Clustered fall',
  drift: 'Windrows',
  mat: 'Deep litter',
  brush: 'Twigs and sprigs',
}

// Stamps use metres for detached organs. A tuft, twig or spray can leave
// multiple connected marks. The scalar height stores the exposed top.
export function fall(f, n, recipe, seed, allowed) {
  const rng = random(seed ^ 0x7ac9f),
    mask = n - 1
  const style = recipe.litterStyle ?? 'pockets'
  const deep = style === 'mat',
    brush = style === 'brush',
    drift = style === 'drift'
  const phi = 2 * Math.PI * rng(),
    phase = rng() * 2 * Math.PI
  const pockets = Array.from({ length: 7 }, () => [rng(), rng(), rng() * Math.PI])
  const meters = recipe.tileMeters ?? 1
  // Small leaves take many more falls to build up a closed mat. Limit
  // overdraw for large leaves and bound the cost of fine material.
  const size = recipe.litter.reduce(
    (s, l) => s + l.weight * Math.min(0.32, (l.length || 0.103) / meters) ** 2,
    0,
  )
  const count = Math.round(
    recipe.count * (deep ? Math.max(2, Math.min(12, 0.038 / Math.max(0.001, size))) : 1),
  )
  const bell = () => rng() + rng() + rng() - 1.5
  const rgb = (c) => [c >> 16, (c >> 8) & 255, c & 255].map((v) => v / 255)
  const old = rgb(0xa16b32),
    straw = rgb(0xc69d58)
  function stamp(x, y, angle, len, width, shape, color, dry, curve) {
    const c = Math.cos(angle),
      s = Math.sin(angle)
    const wood = shape === 'wood',
      blade = shape === 'needle' || shape === 'grass' || shape === 'strip'
    const length = len / 2,
      wide = Math.max(0.52, width / 2)
    const thick = wide + Math.abs(curve) * length
    const rx = Math.ceil(Math.abs(c) * length + Math.abs(s) * thick + 1)
    const ry = Math.ceil(Math.abs(s) * length + Math.abs(c) * thick + 1)
    const chroma = 0.78 + 0.42 * rng()
    const hue = color.map((v, j) => chroma * (wood ? v : v * (1 - dry) + (blade ? straw : old)[j] * dry))
    for (let py = Math.floor(y) - ry; py <= y + ry; py++)
      for (let px = Math.floor(x) - rx; px <= x + rx; px++) {
        const dx = px + 0.5 - x,
          dy = py + 0.5 - y
        const u = (dx * c + dy * s) / length
        if (Math.abs(u) > 1) continue
        const v = (dy * c - dx * s - curve * length * (1 - u * u)) / wide
        const a = Math.abs(v)
        let edge
        if (wood) edge = 0.85 - 0.15 * u
        else if (blade) edge = (1 - 0.28 * u) * (1 - Math.max(0, u - 0.64) * 2.45)
        else if (shape === 'oak')
          edge = Math.sqrt(1 - u * u) * (0.74 + 0.22 * Math.cos(14 * u + v * 0.87)) * (1 + 0.27 * u)
        else if (shape === 'birch') edge = (1 - u * u) * (0.95 - 0.46 * u + 0.055 * Math.cos(37 * u))
        else edge = (1 - u * u) * (0.98 + 0.027 * Math.cos(36 * u)) * (1 - 0.12 * u)
        const alpha = clamp(0.5 + (edge - a) * wide) * Math.min(1, width * 1.5)
        if (!alpha) continue
        const q = (py & mask) * n + (px & mask)
        if (allowed && !allowed[q]) continue
        const i = 5 * q
        const vein =
          wood || blade
            ? 0
            : clamp(1 - 10 * a) + 0.48 * clamp(1 - 7 * Math.abs(Math.sin(Math.PI * (4.5 * u - 1.6 * a))))
        const grain = f[i + 3] - 0.5
        const tint = 0.92 + 0.16 * grain + 0.24 * vein + 0.065 * u + 0.058 * Math.cos((wood ? 17 : 4) * v)
        for (let j = 0; j < 3; j++) f[i + j] += alpha * (hue[j] * tint - f[i + j])
        // Compress the stack as it thickens. Earlier pieces stay underneath.
        const profile = wood ? 0.105 : blade ? 0.043 : 0.069
        const height =
          Math.max(0.53, f[i + 3]) +
          profile * (1 + 0.32 * vein + 0.42 * (1 - a)) * clamp((1 - f[i + 3]) * 2.4)
        f[i + 3] += alpha * (height - f[i + 3])
        f[i + 4] += alpha * ((wood ? 0.84 : 0.54 + 0.28 * dry - 0.095 * vein) - f[i + 4])
      }
  }
  for (let k = 0; k < count; k++) {
    let roll = rng()
    const leaf = recipe.litter.find((l) => (roll -= l.weight) < 0) ?? recipe.litter.at(-1)
    const type = leaf.form ?? 'leaf',
      needle = type === 'needle'
    let x = rng(),
      y = rng(),
      a = rng() * 2 * Math.PI
    if (drift) {
      y = (Math.floor(3 * y) + 0.22 * Math.sin(2 * Math.PI * x + phase) + bell() * 0.17) / 3
      a = Math.atan(0.46 * Math.cos(2 * Math.PI * x + phase)) + bell() * 0.69 + (rng() < 0.5 ? Math.PI : 0)
      if (phi > Math.PI) {
        ;[x, y] = [y, x]
        a = Math.PI / 2 - a
      }
    } else if ((style === 'pockets' || brush) && rng() < 0.78) {
      const [cx, cy, dir] = pockets[Math.floor(rng() * pockets.length)]
      x = cx + bell() * 0.19
      y = cy + bell() * 0.19
      a = dir + bell() * 2
    } else if (deep) a += phi
    x *= n
    y *= n
    const len = Math.min(0.32, (leaf.length || 0.103) / meters) * (0.76 + 0.48 * rng()) * n
    const color = rgb(leaf.color),
      bark = rgb(leaf.stemColor ?? 0x674425)
    const dry = 0.26 + 0.7 * rng()
    const woody = leaf.twig > 0 && rng() < Math.min(0.78, leaf.twig * (brush ? 3.7 : 1))
    // A branch and its lateral shoots share endpoints, including at seams.
    if (woody || type === 'fern' || (needle && rng() < 0.23)) {
      const fern = type === 'fern'
      const stem = Math.min(0.32 * n, Math.max(len * 1.5, (0.083 * n) / meters))
      const stroke = Math.min(0.01 * n, Math.max(0.002 * n, 0.033 * stem))
      const c = Math.cos(a),
        s = Math.sin(a)
      const wood = fern ? color : bark
      stamp(x, y, a, stem, stroke, 'wood', wood, dry, 0)
      const pairs = fern ? 9 : needle ? 12 : 2
      for (let j = 0; j < pairs; j++)
        for (const sign of [-1, 1]) {
          if (!fern && rng() < 0.21) continue
          const t = (j + 0.5) / pairs
          const angle = a + sign * (0.48 + 0.61 * rng())
          const half = stem * (0.18 + 0.2 * rng()) * (1 - 0.62 * t)
          const ox = x + (t - 0.5) * stem * c + (half * Math.cos(angle)) / 2
          const oy = y + (t - 0.5) * stem * s + (half * Math.sin(angle)) / 2
          stamp(
            ox,
            oy,
            angle,
            half,
            fern ? 0.21 * half : needle ? Math.min(0.003 * n, 0.11 * half) : stroke * 0.55,
            fern ? 'leaf' : needle ? 'needle' : 'wood',
            needle ? color : wood,
            dry,
            sign * 0.1,
          )
        }
    } else if (needle || type === 'grass' || type === 'strip' || type === 'palmate') {
      const rays = type === 'palmate' ? 5 : type === 'strip' ? 6 : needle ? 3 : 2
      for (let j = 0; j < rays; j++) {
        const angle = a + (j - (rays - 1) / 2) * (type === 'palmate' ? 0.59 : type === 'grass' ? 0.35 : 0.14)
        const size = len * (0.72 + 0.33 * rng())
        stamp(
          x + (Math.cos(angle) * size) / 2,
          y + (Math.sin(angle) * size) / 2,
          angle,
          size,
          size * leaf.width,
          type,
          color,
          dry,
          bell() * 0.22,
        )
      }
    } else {
      stamp(x, y, a, len, len * leaf.width, type, color, dry, bell() * 0.14)
      if (leaf.twig)
        stamp(
          x - 0.53 * len * Math.cos(a),
          y - 0.53 * len * Math.sin(a),
          a,
          len * 0.19,
          len * 0.023,
          'wood',
          bark,
          dry,
          0,
        )
    }
  }
}
