// Side-by-side relief of real vent deposits. Normalise by support radius
// and nominal relief to separate edifice geometry from the host terrain.
import { preset } from '../src/model.js'
import { geology } from '../src/geology.js'
const regional = process.argv.includes('--fields')
const model = geology(
  regional
    ? {
        ...preset('Bare rock'),
        landSeed: 29,
        radiusKm: 6371,
        geology: 'volcanic',
        ventVariety: 95,
        provincePct: 100,
        peakKm: 5,
        wearPct: 65,
      }
    : { ...preset('Snow line'), geology: 'volcanic', ventVariety: 95, wearPct: 45 },
)
const n = 300,
  gap = 6,
  cols = regional ? 5 : 4,
  w = cols * n + (cols - 1) * gap,
  h = regional ? n : 3 * n + 2 * gap
const rgb = Buffer.alloc(w * h * 3, 14)
const vents = model.vents
const styles = regional
  ? ['summit basin', 'caldera complex', 'basalt steps', 'flood basalt', 'peak field']
  : [
      'cone',
      'caldera',
      'breach',
      'resurgent',
      'twin',
      'fissure',
      'shield',
      'caldera',
      'breach',
      'resurgent',
      'twin',
      'fissure',
    ]
const used = new Set()
for (const [index, style] of styles.entries()) {
  const vent =
    !regional && index === 0
      ? vents.find((v) => v.id === 57365)
      : vents.find((v) => v.form === style && !v.round && !used.has(v))
  used.add(vent)
  console.error(vent.id, vent.form, Math.round(vent.radiusM / 1000) + ' km radius')
  const { up, radius, reliefM } = vent
  const unit = (v) => {
    const d = Math.hypot(...v)
    return v.map((x) => x / d)
  }
  const right = unit([up[2], 0, -up[0]])
  const down = [up[1] * right[2], up[2] * right[0] - up[0] * right[2], -up[1] * right[0]].map((v) => -v)
  const heights = new Float32Array((n + 1) ** 2)
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) {
      const point = unit(
        up.map((v, k) => v + radius * 1.86 * ((i / n - 0.5) * right[k] + (j / n - 0.5) * down[k])),
      )
      const sample = model.sample(point)
      // Include bedrock under the provinces. Pooling makes a thick deposit
      // in valleys, even where the top of the flow is almost level.
      heights[j * (n + 1) + i] = (regional ? sample.height - vent.datumM : sample.lavaM) / reliefM
    }
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const pos = j * (n + 1) + i
      const a = heights[pos],
        b = heights[pos + 1],
        c = heights[pos + n + 1],
        d = heights[pos + n + 2]
      const dx = (b + d - a - c) * n * 0.15,
        dy = (c + d - a - b) * n * 0.15
      const light = (0.66 + 0.58 * dx + 0.47 * dy) / Math.hypot(1, dx, dy)
      const tone = Math.min(245, Math.max(12, 42 + 52 * a + 136 * light))
      const address = (Math.floor(index / cols) * (n + gap) + j) * w + (index % cols) * (n + gap) + i
      for (let k = 0; k < 3; k++) rgb[3 * address + k] = tone
    }
}
process.stdout.write('P6\n' + w + ' ' + h + '\n255\n')
process.stdout.write(rgb)
