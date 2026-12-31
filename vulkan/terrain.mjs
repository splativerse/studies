import { initial, settings, survey } from '../botanist/src/model.js'
import { collection } from '../botanist/src/surfaces.js'
import { shadeRadius, sameHeight } from '../botanist/src/space.js'
import { studies, defaults } from '../lithos/src/model.js'
import { compositions, fieldPreset } from '../lithos/src/fields.js'
import { rock } from './rock.mjs'

const sites = {
  Prairie: ['BSk', 'Cfb', 27],
  'Forest edge': ['Cfb', 'Dfc', 35],
  'Drying savanna': ['Af', 'BWh', 68],
  'Rain shadow': ['Csb', 'BSk', 65],
  Treeline: ['Dfc', 'ET', 45],
  'Ice margin': ['ET', 'EF', 40],
}
export const catalogs = {
  botanist: Object.keys(sites),
  lithos: Object.keys(studies).concat(Object.keys(compositions)),
}
export function params(name, preset) {
  if (name === 'lithos')
    return {
      ...defaults,
      ...(Object.hasOwn(compositions, preset) ? fieldPreset(preset, defaults).params : studies[preset][0]),
      level: 5,
      count: 8192,
      yaw: 0.46,
      pitch: 0.31,
      zoom: 1,
    }
  const [from, to, position] = sites[preset]
  return settings({
    ...initial,
    from,
    to,
    position,
    habitat: preset === 'Prairie' ? 'Grassland' : 'Reference',
  })
}
export function terrain(name, preset, p, w, engine = false) {
  if (name === 'lithos') return rock(p, w, engine)
  const { layout } = collection(survey(p))[0]
  const { roots, rocks, grass = [], recruits = [], side } = layout ?? { roots: [], rocks: [], side: 1 }
  const plants = [...roots, ...[...grass, ...recruits].map((o) => ({ ...roots[o.source], ...o }))].sort(
    (a, b) => b.height - a.height,
  )
  const palette = {
    canopy: [82, 156, 101],
    understory: [212, 149, 57],
    ground: [60, 170, 200],
    rock: [149, 139, 133],
  }
  const values = engine ? new Float32Array(w * w * 4) : new Float32Array(w * w * 3).fill(0.06)
  const scale = w / side
  // Filled regions from botanist/src/claims.js, without SVG outlines and labels.
  function paint(q, r, layer, alpha, channel, id) {
    const cx = w / 2 + scale * q.x,
      cy = w / 2 + scale * q.z,
      radius = engine ? r * scale : Math.max((0.7 * w) / 240, r * scale)
    for (let y = Math.max(0, Math.floor(cy - radius)); y < Math.min(w, cy + radius); y++)
      for (let x = Math.max(0, Math.floor(cx - radius)); x < Math.min(w, cx + radius); x++) {
        if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 > radius ** 2) continue
        if (engine) {
          const k = 4 * (x + w * y) + channel
          if (channel === 3) values[k] = id
          else values[k]++
          continue
        }
        const j = 3 * (x + w * y)
        for (let c = 0; c < 3; c++) values[j + c] += alpha * (palette[layer][c] / 255 - values[j + c])
      }
  }
  for (const q of rocks) paint(q, q.r, 'rock', 0.72, 0)
  for (const q of plants)
    if (!sameHeight(plants.at(-1), q) && (engine || (shadeRadius(q) * 240) / side >= 3))
      paint(q, shadeRadius(q), q.layer, 0.065, 1)
  for (const [i, q] of plants.entries()) {
    paint(q, q.claim, q.layer, 0.17, 2)
    paint(q, q.r, q.layer, 1, 3, i + 1)
  }
  const rows = [w, side, rocks.length, plants.length, plants.at(-1)?.height ?? 0]
  for (const q of rocks) rows.push(q.x, q.z, q.r)
  for (const q of plants) rows.push(q.x, q.z, q.r, q.height, q.radius, q.claim, ...palette[q.layer])
  return {
    kernel: engine ? 'claims' : name,
    data: Float32Array.from(rows),
    values,
    passes: [w * w],
    scratch: 1,
    stats: {
      founders: roots.length,
      plants: plants.length,
      rocks: rocks.length,
      sideM: layout ? side : null,
    },
  }
}
