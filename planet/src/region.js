import prediction from '../examples/coast-90m.json' with { type: 'json' }
import { terrainPatch } from '../scripts/diffusion/patch.js'
export const coast = prediction.config
let terrain, drainage, heights
export function coastHeights() {
  if (!heights) {
    const bytes = atob(prediction.heights)
    const grid = new DataView(Uint8Array.from(bytes, (c) => c.charCodeAt(0)).buffer)
    heights = Float32Array.from({ length: 1024 ** 2 }, (_, i) => grid.getInt16(2 * i, true) / 20)
  }
  return heights
}
export function region(mode, percent = 20) {
  if (mode === 'off') return null
  if (!terrain) {
    terrain = terrainPatch(coast, coastHeights(), 'coast-90m-v1')
  }
  if (mode === 'locked') return terrain
  if (mode === 'raw' || percent === 0) return terrain.signed
  drainage ??= terrain.estuaries()
  return {
    ...drainage,
    id: drainage.id + '/' + percent,
    elevation(up, h) {
      const raw = terrain.signed.elevation(up, h)
      return raw + ((drainage.elevation(up, h) - raw) * percent) / 100
    },
  }
}
