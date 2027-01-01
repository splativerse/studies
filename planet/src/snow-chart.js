// North-up 90 m charts in the same body frame as the Geologist survey.
import { weather } from '../../atmos/src/weather.js'
import { tangentAxes } from '../scripts/diffusion/scenario.js'
import { coast, coastHeights } from './region.js'
import { snowPitchM, placeSnow, retention } from './snow-placement.js'
import { preset } from './model.js'

export const cases = {
  water: { world: 'Snow line', temperature: 2, insolation: 100 },
  methane: { world: 'Methane lakes', temperature: 10 },
  dry: { world: 'Snow line', temperature: 2, insolation: 100, humidity: 0 },
  warm: { world: 'Snow line' },
  airless: { world: 'Lunar highlands' },
}

export function snowExample(name, tick = 64, seed = 1729) {
  if (!Object.hasOwn(cases, name)) throw Error('Unknown scenario')
  const { world, ...changes } = cases[name]
  return { ...preset(world), geology: 'plates', detailPct: 0, deposits: 'right', ...changes, tick, seed }
}

export function coastCentre(medium) {
  const scale = Math.PI / (2 * coast.pixels)
  const lon = (coast.x + 512) * scale
  const lat =
    medium === 'methane' ? (35 * Math.PI) / 180 : Math.atan(-Math.tan((coast.y + 512) * scale) * Math.cos(lon))
  return [Math.sin(lon) * Math.cos(lat), Math.sin(lat), Math.cos(lon) * Math.cos(lat)]
}

// Reuse the immutable reference heights for controlled comparisons. A live
// survey instead queries the same ground function as the terrain inspector.
export function snowChart(p, reference, centre = coastCentre(p.medium), source = null) {
  const n = source ? 256 : 1024
  const axes = tangentAxes(centre)
  const [east, north] = axes
  const air = weather(reference).at(centre[2], centre[1], centre[0])
  const angle = (air.bearing * Math.PI) / 180
  const lat = Math.atan2(centre[1], Math.hypot(centre[0], centre[2]))
  const forcing = {
    heightScaleM: 420,
    hollowScaleM: 35,
    mobility: 1,
    gravity: p.gravity,
    windEast: air.wind * Math.cos(angle),
    windSouth: air.wind * Math.sin(angle),
    poleward: Math.sin(2 * lat) * Math.cos((p.axialTilt * Math.PI) / 180),
  }
  const mid = (n - 1) / 2
  const offset = Float64Array.from({ length: n }, (_, i) =>
    Math.tan(((i - mid) * snowPitchM) / (p.radiusKm * 1000)),
  )
  const pos = [0, 0, 0]
  function point(k) {
    const u = offset[k % n],
      v = -offset[Math.floor(k / n)]
    for (let j = 0; j < 3; j++) pos[j] = centre[j] + east[j] * u + north[j] * v
    return pos
  }
  const heightM = source ? new Float32Array(n * n) : coastHeights()
  if (source)
    for (let k = 0; k < heightM.length; k++) {
      const up = point(k),
        length = Math.hypot(...up)
      for (let j = 0; j < 3; j++) up[j] /= length
      heightM[k] = source.ground(up)
    }
  const wet = Uint8Array.from(heightM, (h) => h <= 0)
  const terrain = source?.terrainId ?? 'Fixed Snow line signed coast, reused as a terrain control'
  let preference
  function sample(field) {
    const mass = new Float32Array(n * n),
      persistent = new Float32Array(n * n),
      w = {}
    if (field.deposits)
      for (let k = 0; k < n * n; k++) {
        if (wet[k]) continue
        const up = point(k)
        field.deposits.sample(up[2], up[1], up[0], w)
        mass[k] = w.snowKgM2
        persistent[k] = w.persistentSnowKgM2
      }
    return { n, heightM, wet, mass, persistent, forcing, axes, terrain }
  }
  function place(field) {
    const input = sample(field)
    if (!input.mass.some((v) => v > 0))
      return { ...input, snowKgM2: input.mass, persistentSnowKgM2: input.persistent }
    preference ??= retention(heightM, n, forcing)
    return { ...input, ...placeSnow({ ...input, preference }) }
  }
  return { sample, place }
}

export function snowTotals({ mass, persistent, snowKgM2, persistentSnowKgM2 }) {
  const sum = (a) => a.reduce((s, v) => s + v, 0) * snowPitchM ** 2
  const totals = {
    regional: sum(mass),
    placed: sum(snowKgM2),
    floor: sum(persistent),
    placedFloor: sum(persistentSnowKgM2),
  }
  for (const [a, b] of [
    [totals.regional, totals.placed],
    [totals.floor, totals.placedFloor],
  ])
    if (!Number.isFinite(b) || Math.abs(a - b) > 1e-6 * Math.max(1, a)) throw Error('Unbalanced snow mass')
  return totals
}

export function snowFiles(chart, params, scenario) {
  const { n, heightM, mass, snowKgM2, persistentSnowKgM2, forcing, axes, terrain } = chart
  const mid = (n - 1) / 2
  const manifest = {
    revision: 'snow-placement-v1',
    scenario,
    params,
    forcing,
    axes,
    totalsKg: snowTotals(chart),
    coordinates:
      'Body +Y north, +Z longitude zero, east +X. Rows east, north, centre. Centre pixel (' +
      mid +
      ',' +
      mid +
      ').',
    wet: 'heightM <= 0',
    width: n,
    height: n,
    pitchM: snowPitchM,
    order: 'North to south rows, west to east columns, pixel centres',
    format: 'Float32LE',
    terrain,
    units: 'kg/m2 except heightM in metres',
    files: {},
  }
  const files = {}
  for (const [key, grid] of Object.entries({ heightM, regionalKgM2: mass, snowKgM2, persistentSnowKgM2 })) {
    const file = key + '.f32'
    const bytes = new Uint8Array(grid.byteLength)
    const data = new DataView(bytes.buffer)
    for (let i = 0; i < grid.length; i++) data.setFloat32(4 * i, grid[i], true)
    files[file] = bytes
    manifest.files[key] = { file }
  }
  return { manifest, files }
}
