// Optional surface fields share the terrain's exact vertex addresses.
// The host chooses placements and maps these relative weights to recipes.
import { clamp } from '../../atlas/paint.js'
import { direction, pageSize, span } from './cube.js'
import { featureIndex } from './features.js'

export const families = ['volcanic', 'basement', 'sedimentary', 'ice']
function weights(s, h, basin, w) {
  const frozen = !w
    ? 0
    : h <= 0
      ? w.ice / Math.max(0.01, w.wet)
      : (w.snowCover ?? 0) / Math.max(0.1, 1 - w.wet)
  const ice = Math.round(255 * clamp(Math.max(frozen, h > 0 ? (s?.shell ?? 0) : 0)))
  const exposed = 255 - ice
  const lava =
    (s?.lavaM ?? 0) + (s?.basaltM ?? 0) + (s?.blanketM ?? 0) + (s?.shieldM ?? 0) + (s?.provinceM ?? 0)
  const deposit = (s?.delta ?? 0) + (s?.looseM ?? 0)
  const igneous = clamp(lava / (lava + 90) + 0.35 * (s?.rift ?? 0))
  const volcanic = Math.round(exposed * igneous * (1 - 0.85 * clamp((s?.looseM ?? 0) / 130)))
  const loose = basin
    ? 0.96
    : clamp(0.15 + 0.43 * Math.exp(-Math.abs(h) / 450) + deposit / 125 + 0.22 * (s?.grain ?? 0))
  const sedimentary = Math.round((exposed - volcanic) * loose)
  return [volcanic, exposed - volcanic - sedimentary, sedimentary, ice]
}

export function surfaceFields(p, model, terrainId, ground, surfaceWater, features, boundaryAt) {
  const nearbyVents = featureIndex(
    features.vents,
    (v) => v.up,
    (v) => Math.max(v.sheetRadius ?? v.radius, v.shield?.radius ?? 0),
  )
  const nearbyImpacts = featureIndex(
    features.impacts,
    (c) => c.up,
    (c) => c.radius,
  )
  const nearbyGorges = features.gorges.length ? model.terrain.layers.nearbyGorges : null
  let nearbyChannels
  const processes = [
    'upliftM',
    'orogenM',
    'subsidenceM',
    'fillM',
    'marginM',
    'lavaM',
    'basaltM',
    'blanketM',
    'provinceM',
    'shieldM',
    'talusM',
    'craterSedimentM',
    'depressionM',
    'preImpactM',
    'strikeM',
    'postImpactM',
    'impactM',
    'fractureM',
    'incisionM',
  ]
  function sampler(tick = p.tick) {
    if (tick !== null && (!Number.isFinite(tick) || tick < 0 || tick > 0xffffffff))
      throw Error('Invalid time')
    const water = surfaceWater()
    const boundary = boundaryAt(tick)
    const w = {}
    return (up) => {
      const [x, y, z] = up
      const pt = model.terrain.sample(z, y, x)
      const heightM = ground(up, pt)
      const pool = water?.sample(up, heightM)
      const weather = boundary?.sample(z, y, x, w)
      const geology = p.right === 'flat' ? null : pt.geology
      return {
        geology,
        heightM,
        body: pool?.body,
        depthM: pool?.depthM ?? 0,
        weights: weights(geology, heightM, pool, weather),
      }
    }
  }
  function surfaceTile(face, x, z, level = 0, tick = p.tick) {
    const count = pageSize(face, x, z, level)
    const at = sampler(tick)
    const size = (span + 1) ** 2
    const heightM = new Float32Array(size),
      depthM = new Float32Array(size)
    const basinId = new Int32Array(size).fill(-1),
      materials = new Uint8Array(size * 4)
    const changes = {}
    const bodies = new Map()
    for (let j = 0; j <= span; j++)
      for (let i = 0; i <= span; i++) {
        const k = j * (span + 1) + i
        const point = at(direction(face, x * span + i, z * span + j, count * span))
        heightM[k] = point.heightM
        depthM[k] = point.depthM
        materials.set(point.weights, k * 4)
        if (point.geology)
          for (const name of processes) {
            const value = point.geology[name]
            if (value) (changes[name] ??= new Float32Array(size))[k] = value
          }
        if (point.body) {
          const { bottom, level, kind, spill, floor } = point.body
          basinId[k] = bottom
          if (!bodies.has(bottom)) bodies.set(bottom, { bottom, level, kind, spill, floor })
        }
      }
    // A cube tile spans at most pi/(2*count) from its centre by two
    // coordinate steps. Query conservative caps, including crossing curves
    // with both endpoints outside. Never introduce tile-local feature IDs.
    const up = direction(face, x + 0.5, z + 0.5, count)
    const extent = Math.PI / (2 * count)
    nearbyChannels ??= featureIndex(
      surfaceWater()?.channels ?? [],
      (r) => r.a,
      (r) => r.radius,
    )
    return {
      terrainId,
      revision: 'mundus-surface-v1',
      home: [face, x, z],
      level,
      tick,
      heightM,
      depthM,
      basinId,
      bodies: [...bodies.values()],
      materials,
      channels: nearbyChannels(up, extent),
      vents: nearbyVents(up, extent),
      impacts: nearbyImpacts(up, extent),
      fractures: model.terrain.layers?.nearbyFractures?.(up, extent) ?? [],
      gorges: nearbyGorges?.(up, extent) ?? [],
      changes,
    }
  }
  return { surfaceTile, sampler }
}
