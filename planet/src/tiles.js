import { terrainKey } from './format.js'
import { geologicMap } from './geologic-map.js'
import { landformDefaults, landformControls, impactControls } from './landforms.js'
import { surfaceFields } from './surface.js'
import { rivers } from './rivers.js'
import { noiseField, clamp } from '../../atlas/paint.js'
import { weather } from '../../atmos/src/weather.js'
import { precipitation } from './deposits.js'
import { masks } from './ventus.js'
import { experiment } from './model.js'
import { direction, owner, pageSize, span } from './cube.js'
import { basins } from './basins.js'

const steps = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const difference = (a, b) => a.map((v, i) => v - b[i])

// A Survey uses Bodies' body axes. Orbis and Ventus start the same
// longitude at +X and move east towards +Z.
const toStudies = ([x, y, z]) => [z, y, x]

export function tileSource(params, patch = null) {
  const p = { ...landformDefaults, ...params }
  const model = experiment(p.right === 'flat' && p.medium !== 'none' ? { ...p, detailPct: 0 } : p)
  if (!model.terrain) throw Error('A pressure deck has no ground tiles')
  const radiusM = p.radiusKm * 1000,
    mask = p.medium === 'none' ? 'dry' : p.right
  if (!Object.hasOwn(masks, mask)) throw Error('Unknown ground mask')
  const noise = noiseField(p.landSeed ^ 0x5b621d)
  const detailed = p.detailPct && p.peakKm && model.terrain.layers && mask !== 'flat'
  const baseId = [
    p.geology === 'volcanic'
      ? 'planet-volcanic-v1'
      : model.terrain.layers
        ? 'planet-plates-v1'
        : 'planet-ground-v1',
    p.landSeed,
    p.radiusKm,
    p.medium === 'none' ? 0 : p.coverage,
    p.peakKm,
    mask === 'flat' ? 'flat' : mask === 'dry' ? 'dry' : 'coast',
    ...(model.terrain.layers && Object.keys(landformControls).some((k) => p[k])
      ? [
          'landforms-v1',
          ...Object.keys(landformDefaults)
            .filter((k) => !Object.hasOwn(impactControls, k))
            .map((k) => p[k]),
          ...(Object.keys(impactControls).some((k) => p[k])
            ? ['impacts-v1', ...Object.keys(impactControls).map((k) => p[k])]
            : []),
        ]
      : []),
    ...(detailed ? ['relief-v1', p.detailPct] : []),
  ].join('/')
  if (patch && terrainKey(patch.terrainId) !== baseId) throw Error('Patch belongs to a different terrain')
  const terrainId = patch ? baseId + '/' + patch.id : baseId
  // One continuous point field. A request never chooses the seed, noise
  // scale or waterline. All levels agree at coincident vertices.
  const ground = (up) => heightAt(up)
  function heightAt(up, point) {
    const original = terrain(up, point)
    return patch?.elevation ? Math.fround(patch.elevation(up, original)) : original
  }
  function terrain(up, point) {
    const [x, y, z] = toStudies(up)
    const pt = point ?? model.terrain.sample(x, y, z)
    const wet = pt.wet && mask !== 'dry'
    // The plate model supplies signed metres including the ocean floor.
    // Orbis supplies a shoreline and relative relief, with synthetic depth.
    let broad = pt.heightM
    if (broad === undefined) {
      const shore = mask === 'dry' ? 1 : clamp(Math.abs(pt.shoreOffset) / 0.08)
      if (wet) return Math.fround(-Math.max(0.01, shore * (500 + 3000 * Math.abs(pt.shoreOffset))))
      broad = shore * p.peakKm * 1000 * Math.max(0.03, clamp(0.17 + (pt.relief - 1) * 80))
    } else if (wet) return Math.fround(broad)
    else broad = Math.max(0.01, broad)
    if (mask === 'flat' || !p.peakKm) return Math.fround(0.01)
    if (detailed && p.detailPct >= 20) return Math.fround(broad)
    let detail = 0
    for (let wavelength = 24000; wavelength >= 3; wavelength *= 0.35) {
      const k = radiusM / wavelength
      detail += Math.min(0.08, 0.000008 * wavelength) * noise(x * k, y * k, z * k)
    }
    const smoothFloor = Math.max(pt.geology?.basalt ?? 0, clamp((pt.geology?.craterSedimentM ?? 0) / 60))
    // Additional regional relief should not multiply every metre of grit.
    const volcanic = (pt.geology?.shieldM ?? 0) + (pt.geology?.provinceM ?? 0)
    const settled = Math.max(smoothFloor, clamp(volcanic / 900))
    const original = broad * (1 + detail * (1 - 0.92 * settled) * (detailed ? 1 - p.detailPct / 20 : 1))
    return Math.fround(Math.max(0.01, patch?.refine ? patch.refine(up, broad, original) : original))
  }
  let routes, epoch, air, water, field
  function surfaceWater() {
    if (water === undefined) water = rivers(ground, p, model)
    return water
  }
  function drainage() {
    if (routes === undefined)
      routes = mask === 'dry' || p.coverage === 0 || p.coverage === 100 ? null : basins(ground, radiusM)
    return routes
  }
  function atmosphere(tick) {
    if (tick === null || p.medium === 'none') return null
    if (epoch !== tick) {
      field = model.frame(tick)[1].field
      air = weather(field)
      epoch = tick
    }
    return air
  }
  function tile(face, x, z, level = 0, tick = p.tick) {
    if (tick !== null && (!Number.isFinite(tick) || tick < 0 || tick > 0xffffffff))
      throw Error('Invalid time')
    const count = pageSize(face, x, z, level),
      n = count * span
    const heightM = new Float32Array((span + 1) ** 2)
    for (let j = 0; j <= span; j++)
      for (let i = 0; i <= span; i++)
        heightM[j * (span + 1) + i] = ground(direction(face, x * span + i, z * span + j, n))

    // Use the owner's chart even for rotated halo cells. The two sample
    // axes are not orthogonal everywhere on a tangent cube.
    function measurement(f, c, r, inside) {
      const a = c * 8 + 4,
        b = r * 8 + 4
      const at = (i, j) =>
        inside ? heightM[(j - z * span) * (span + 1) + i - x * span] : ground(direction(f, i, j, n))
      const up = direction(f, a, b, n),
        h = at(a, b)
      const edge = steps.map(([u, v]) => at(a + 4 * u, b + 4 * v))
      const axes = steps.map(([u, v]) => direction(f, a + u, b + v, n))
      const dx = difference(axes[1], axes[0]),
        dz = difference(axes[3], axes[2])
      const xx = dot(dx, dx),
        xz = dot(dx, dz),
        zz = dot(dz, dz)
      const hx = (at(a + 1, b) - at(a - 1, b)) / radiusM,
        hz = (at(a, b + 1) - at(a, b - 1)) / radiusM
      const grade = Math.sqrt(
        Math.max(0, (zz * hx * hx + xx * hz * hz - 2 * xz * hx * hz) / (xx * zz - xz * xz)),
      )
      const wet = [h, ...edge].filter((v) => v <= 0).length / 5
      return [...up, h, 0, grade, wet]
    }
    const cells = [],
      halo = [],
      reliefM = [],
      profileM = [],
      climate = [],
      basinIds = []
    const network = drainage(),
      sky = atmosphere(tick)
    for (let j = -1; j <= 8; j++)
      for (let i = -1; i <= 8; i++) {
        const c = x * 8 + i,
          r = z * 8 + j
        if (i < 0 || j < 0 || i >= 8 || j >= 8) {
          if (!level) halo.push(measurement(...owner(face, c, r, count * 8), false))
          continue
        }
        const cell = measurement(face, c, r, true)
        cells.push(cell)
        if (!level) {
          const centre = (j * 8 + 4) * (span + 1) + i * 8 + 4
          const offsets = steps.map(([u, v]) => u + v * (span + 1))
          reliefM.push(offsets.map((step) => heightM[centre + 4 * step]))
          profileM.push(offsets.flatMap((step) => [1, 2, 3].map((t) => heightM[centre + t * step])))
        }
        if (network) {
          const w = network.width,
            k = w / (count * 8)
          basinIds.push((face * w + Math.floor((r + 0.5) * k)) * w + Math.floor((c + 0.5) * k))
        }
        if (sky) {
          const w = sky.at(...toStudies(cell)),
            rates = precipitation(w, p.medium)
          climate.push({
            rainKgM2Day: rates.rain,
            snowKgM2Day: rates.snow,
            snowKgM2: w.snowKgM2,
            persistentSnowKgM2: w.persistentSnowKgM2,
            ice: w.ice,
            fetch: w.fetch,
          })
        }
      }
    const home = [face, x, z]
    const request =
      level > 9
        ? null
        : {
            home,
            radiusM,
            cells,
            ...(level
              ? { surveyLevel: level, woodyOnly: true, coverV1: true }
              : { halo, reliefM, profileM, woodyOnly: false, facts: true }),
          }
    return {
      terrainId,
      home,
      level,
      tick,
      heightM,
      request,
      basinIds: network ? basinIds : null,
      climate: sky ? climate : null,
    }
  }
  const layers = mask === 'flat' ? null : model.terrain.layers
  let vectors
  const features = {
    vents: layers?.vents ?? [],
    impacts: layers?.impacts ?? [],
    gorges: layers?.gorges ?? [],
    fractures: layers?.fractures ?? [],
  }
  return {
    terrainId,
    radiusM,
    geologyAt: layers?.sample,
    ground,
    tile,
    drainage,
    surfaceWater,
    geologicMap(...args) {
      vectors ??= geologicMap(layers, terrainId, radiusM, ground)
      return vectors(...args)
    },
    ...features,
    ...surfaceFields(
      p,
      model,
      terrainId,
      heightAt,
      surfaceWater,
      features,
      (tick) => atmosphere(tick) && field.boundary,
    ),
  }
}

// Bodies overview, south to north in half-degree cells. Keep depths for
// review. The binary heights writer replaces those samples with its sea code.
export function overview(source) {
  const data = new Float32Array(720 * 360)
  for (let j = 0; j < 360; j++) {
    const lat = ((j - 179.5) * Math.PI) / 360
    for (let i = 0; i < 720; i++) {
      const lon = ((i - 359.5) * Math.PI) / 360
      data[720 * j + i] = source.ground([
        Math.cos(lat) * Math.sin(lon),
        Math.sin(lat),
        Math.cos(lat) * Math.cos(lon),
      ])
    }
  }
  return data
}
