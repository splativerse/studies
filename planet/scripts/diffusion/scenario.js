import { preset } from '../../src/model.js'
import { pages } from '../../src/cube.js'

// Older guides stored just geology and land seed, always on Snow line.
export function parameters(guide) {
  const params = guide.params ?? { ...preset('Snow line'), geology: guide.geology ?? 'orbis', landSeed: guide.seed }
  if (params.landSeed !== guide.seed || (guide.geology && params.geology !== guide.geology))
    throw Error('Guide and planet disagree')
  return params
}

export function scenario(saved, seed) {
  if (saved.tool !== 'Mundus' || saved.version !== 1) throw Error('Expected a v1 Planet Lab save')
  const p = { ...preset(saved.params.world), ...saved.params, detailPct: 0 }
  if (seed !== undefined) {
    if (!/^\d+$/.test(seed) || Number(seed) > 0xffffffff) throw Error('Use an unsigned 32-bit land seed')
    p.landSeed = Number(seed)
  }
  return { tool: saved.tool, version: 1, params: p, review: saved.review }
}

export function savedSite(review) {
  const { face, x, z, fold } = review ?? {}
  if (!Number.isInteger(face) || face < 0 || face > 5 ||
      ![x, z].every((v) => Number.isFinite(v) && v >= 0 && v <= pages))
    throw Error('Save a location in Geologist before using --site saved')
  return { face, x, z, fold: face === 2 && x === pages && !!fold }
}

// Rotate the local +Z chart to an arbitrary site, including the poles.
export function tangentAxes(up) {
  const [x, y, z] = up
  const r = Math.hypot(x, z)
  const east = r ? [z / r, 0, -x / r] : [1, 0, 0]
  return [east, [y * east[2], r, -y * east[0]], up]
}
