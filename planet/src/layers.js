// Shared scales keep an orbital sample comparable with a tile probe.
// Stored erosion magnitudes are positive. Display their effect on elevation.
const channels = {
  plate: ['Plate ID'],
  height: ['Final elevation', 6000],
  detailM: ['Diffusion detail', 180],
  rock: ['Bedrock', 6000],
  delta: ['Erosion and transport', 250],
  upliftM: ['Uplift', 1300],
  orogenM: ['Super uplift', 2000],
  subsidenceM: ['Subsidence', 900, -1],
  fillM: ['Sediment fill', 600],
  marginM: ['Coastal erosion', 80],
  depressionM: ['Broad basins', 2000],
  basaltM: ['Basalt fill', 1400],
  blanketM: ['Lava sheets', 450],
  provinceM: ['Volcanic fields', 1500],
  shieldM: ['Giant shields', 10000],
  talusM: ['Shield debris', 1200],
  lavaM: ['Local vents', 2200],
  hostM: ['Before impacts', 6000],
  preImpactM: ['Pre-impact wear', 250],
  strikeM: ['Excavation and ejecta', 900],
  postImpactM: ['Post-impact wear', 250],
  craterSedimentM: ['Crater sediment', 300],
  impactM: ['Net impact relief', 900],
  incisionM: ['Gorges', 300, -1],
  fractureM: ['Ice fractures', 180],
  looseM: ['Loose material', 250],
}
export const layerNames = Object.fromEntries(Object.entries(channels).map(([key, [name]]) => [key, name]))
export const isChannel = (key) => Object.hasOwn(channels, key)
export const channelValue = (key, g) => (g[key] ?? 0) * (channels[key][2] ?? 1)
export function reading(key, g) {
  const value = channelValue(key, g)
  return key === 'plate'
    ? 'Plate ' + value
    : layerNames[key] + ' · ' + value.toLocaleString('en-US', { maximumFractionDigits: 1 }) + ' m'
}
export function legend(key) {
  return key === 'plate'
    ? 'Each colour marks a plate. Select a point to read its ID.'
    : 'Amber below zero · Slate at zero · Teal above zero · Full colour at ±' +
        channels[key][1].toLocaleString('en-US') +
        ' m'
}
export function tint(key, g) {
  const v = channelValue(key, g)
  if (key === 'plate') return [0, 2, 4].map((i) => 146 + 78 * Math.cos(v * 2.4 + i))
  const a = Math.sqrt(Math.min(1, Math.abs(v) / channels[key][1]))
  return v < 0 ? [36 + 218 * a, 49 + 124 * a, 64 + 16 * a] : [36 + 60 * a, 49 + 194 * a, 64 + 150 * a]
}
