// A seeded, static reconstruction. Plate rotations are instantaneous directions,
// not a geological time integration. Coordinates here use the Bodies convention.
import { clamp, mix, noiseField, random } from '../../atlas/paint.js'
import { landformDefaults, provinces, broadBasins, gorges } from './landforms.js'
import { fractures } from './fractures.js'
import { impacts } from './impacts.js'
import { volcanoes } from './volcanoes.js'
import { basins } from './basins.js'
import { locate, owner, pages } from './cube.js'

const bell = (x) => Math.exp(-x * x)
const smooth = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t))
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
function unit(v) {
  const r = Math.hypot(...v)
  return v.map((x) => x / r)
}
function plates(seed) {
  const rng = random(seed ^ 0x69c31)
  const noise = noiseField(seed ^ 0x49723)
  const count = 18
  const phase = 2 * Math.PI * rng()
  const sites = Array.from({ length: count }, (_, i) => {
    const a = phase + i * 2.39996323 + 0.35 * (rng() - 0.5)
    const y = 1 - (2 * (i + 0.2 + 0.6 * rng())) / count,
      r = Math.sqrt(1 - y * y)
    const centre = [r * Math.cos(a), y, r * Math.sin(a)]
    const spin = Array.from({ length: 3 }, () => rng() - 0.5)
    // Old crust is elongated along a tangent axis. Its margins need not
    // coincide with modern boundaries. Some plates carry only oceanic crust.
    const axis = unit(cross(centre, spin))
    return {
      centre,
      spin,
      axis,
      stretch: 0.35 + rng() * 1.55,
      buoyancy: rng() < 0.38 ? -0.24 : 0.11 + 0.21 * rng(),
      age: rng(),
    }
  })
  // For a pair of plates, closing speed is the relative tangent velocity
  // projected on their shared normal. Precompute n cross (omegaA - omegaB).
  const pairs = sites.map((a) =>
    sites.map((b) => {
      const delta = b.centre.map((v, i) => v - a.centre[i])
      const length = Math.hypot(...delta) || 1
      return {
        length,
        rate: cross(
          delta.map((v) => v / length),
          a.spin.map((v, i) => v - b.spin[i]),
        ),
      }
    }),
  )
  const scores = new Float64Array(count)
  const ids = new Int32Array(count)
  return function structure(up) {
    const [x, y, z] = up
    const warp = (k) =>
      0.13 * noise(x * 4 + k, y * 4, z * 4) +
      0.053 * noise(y * 11, z * 11 + k, x * 11) +
      0.019 * noise(z * 33, x * 33, y * 33 + k)
    const q = unit([x + warp(0), y + warp(109), z + warp(227)])
    const regional = noise(x * 6, y * 6, z * 6)
    const grain =
      0.6 * noise(z * 21, y * 21, x * 21) +
      0.28 * noise(x * 62, z * 62, y * 62) +
      0.12 * noise(x * 174, y * 174, z * 174)
    let best = -Infinity,
      plate = 0,
      crust = -Infinity,
      age = 0
    for (let i = 0; i < count; i++) {
      const a = sites[i],
        score = (scores[i] = dot(q, a.centre))
      if (score > best) {
        best = score
        plate = i
      }
      const core = score - 1 + a.buoyancy - a.stretch * dot(q, a.axis) ** 2
      // Smooth maximum joins neighbouring continental blocks.
      const blend = clamp(0.5 + (core - crust) / 0.14)
      age = mix(age, a.age, blend)
      crust = Math.max(core, crust) + 0.07 * Math.min(blend, 1 - blend) ** 2 * 2
    }
    let active = 0
    for (let i = 0; i < count; i++) if (best - scores[i] < 0.19) ids[active++] = i
    let convergence = 0,
      rift = 0,
      foreland = 0,
      weight = 0
    for (let a = 0; a < active; a++)
      for (let b = 0; b < a; b++) {
        const i = ids[a],
          j = ids[b],
          pair = pairs[i][j]
        const gap = (scores[i] - scores[j]) / pair.length
        const along = best - Math.max(scores[i], scores[j])
        const w = bell(along / 0.032) * smooth((0.19 - Math.abs(scores[i] - scores[j]) - along) / 0.06)
        const speed = dot(pair.rate, up)
        const peak = bell(gap / 0.031)
        weight += w * peak
        if (speed > 0) {
          convergence += speed * w * (0.65 * peak + 0.35 * bell(gap / 0.079))
          foreland += speed * w * bell((Math.abs(gap) - 0.105) / 0.048)
        } else rift -= speed * w * bell(gap / 0.047)
      }
    const norm = Math.max(1, weight)
    convergence /= norm
    rift /= norm
    // Separate continental position from sharp relief so a ridge doesn't
    // turn a whole ocean basin into a strip of land.
    const level =
      crust +
      0.078 * regional +
      0.052 * grain +
      (0.19 + 0.095 * grain) * convergence -
      0.235 * rift -
      0.061 * foreland
    return { plate, level, age, convergence, rift, foreland, regional, grain }
  }
}

// Turn cell-centred transport into a continuous grid. At a cube corner
// there are three incident cells. Each face sees the same three values.
function vertices(n, field) {
  const values = new Float32Array(6 * (n + 1) ** 2)
  let k = 0
  for (let f = 0; f < 6; f++)
    for (let z = 0; z <= n; z++)
      for (let x = 0; x <= n; x++) {
        let sum = 0,
          count = 0
        for (let r = z - 1; r <= z; r++)
          for (let c = x - 1; c <= x; c++) {
            if ((r < 0 || r >= n) && (c < 0 || c >= n)) continue
            const [face, i, j] = owner(f, c, r, n)
            sum += field[(face * n + j) * n + i]
            count++
          }
        values[k++] = sum / count
      }
  return (up) => {
    const p = locate(up)
    const u = clamp(p.x / pages) * n,
      v = clamp(p.z / pages) * n
    const i = Math.min(n - 1, Math.floor(u)),
      j = Math.min(n - 1, Math.floor(v))
    const k = (p.face * (n + 1) + j) * (n + 1) + i
    return mix(mix(values[k], values[k + 1], u - i), mix(values[k + n + 1], values[k + n + 2], u - i), v - j)
  }
}

// One bounded episode of erosion. Route eroded volume from tributaries to
// their receivers. Slow flow fills depressions and deposits at mouths.
export function transport(graph, radiusM) {
  const { width: n, receiver, areaM2, spillM, heightM } = graph
  const size = receiver.length
  const change = new Float32Array(size),
    load = new Float64Array(size)
  const area = areaM2.slice(),
    pending = new Uint8Array(size)
  const queue = new Int32Array(size)
  let front = 0,
    end = 0,
    eroded = 0,
    deposited = 0,
    exported = 0
  for (let i = 0; i < size; i++) {
    const down = receiver[i]
    if (down < 0) continue
    area[down] -= areaM2[i]
    pending[down]++
  }
  for (let i = 0; i < size; i++) if (!pending[i]) queue[end++] = i
  while (front < end) {
    const i = queue[front++],
      j = receiver[i]
    if (j < 0) {
      if (load[i] > 0) {
        const cell = (4 * Math.PI * radiusM ** 2) / size
        const depth = Math.min(140, (load[i] / cell) * 0.65)
        change[i] = depth
        deposited += depth * cell
        exported += load[i] - depth * cell
      }
      continue
    }
    const drop = spillM[i] - spillM[j]
    const slope = drop / Math.sqrt(area[i])
    const flow = clamp(Math.log2(areaM2[i] / area[i]) / 8)
    const cut = Math.min(heightM[i] * 0.5, (18 + 670 * flow) * Math.sqrt(clamp(slope * 100)))
    const fill = Math.min(
      Math.max(0, spillM[i] - heightM[i]) + 55,
      ((load[i] / area[i]) * 0.35) / (1 + 600 * slope),
    )
    change[i] = fill - cut
    eroded += cut * area[i]
    deposited += fill * area[i]
    load[j] += load[i] + (cut - fill) * area[i]
    if (--pending[j] === 0) queue[end++] = j
  }
  if (end !== size) throw Error('Cyclic drainage')
  return { change, eroded, deposited, exported }
}

// Coastal exposure is sampled on the fixed pre-uplift survey. Using
// neighbour fractions avoids applying shoreline erosion in inland lows.
function coastField({ width: n, heightM }) {
  const fraction = new Float32Array(heightM.length)
  for (let i = 0; i < heightM.length; i++) {
    const f = Math.floor(i / (n * n)),
      x = i % n,
      z = Math.floor(i / n) % n
    let ocean = 0
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++) {
        const [face, u, v] = owner(f, x + a, z + b, n)
        ocean += Number(heightM[(face * n + v) * n + u] <= 0)
      }
    fraction[i] = ocean / 9
  }
  return vertices(n, fraction)
}

export function geology(params) {
  const p = { ...landformDefaults, ...params }
  const { landSeed, radiusKm, coverage, peakKm, medium, geology } = p
  const structure = plates(landSeed)
  const wet = medium === 'none' ? 0 : coverage
  const levels = Float64Array.from({ length: 16384 }, (_, i) => {
    const y = 1 - (i + 0.5) / 8192,
      r = Math.sqrt(1 - y * y),
      a = i * 2.39996323
    return structure([r * Math.cos(a), y, r * Math.sin(a)]).level
  }).sort()
  const sea =
    wet === 0
      ? levels[0] - 1
      : wet === 100
        ? levels.at(-1) + 1
        : levels[Math.floor((wet * levels.length) / 100)]
  const radiusM = radiusKm * 1000
  const noise = noiseField(landSeed ^ 0x73df)
  function bedrock(up, s = structure(up)) {
    const { level, regional, grain, age, convergence, rift, foreland } = s
    const t = level - sea
    if (t <= 0) {
      const shelf = smooth(-t / 0.11)
      return -Math.max(
        0.01,
        shelf * (4100 + 850 * age - 2400 * rift + 800 * convergence + 660 * grain) - t * 1600,
      )
    }
    const plateau = smooth((t - 0.055) / 0.15) * smooth((age - 0.33) / 0.38)
    const belt = convergence * (0.96 + 0.34 * regional + 0.67 * grain)
    const base = 0.057 + 0.052 * regional + (0.019 + 0.047 * plateau) * grain + 0.24 * plateau + 0.082 * age
    const lift = base + 1.02 * belt - 0.18 * rift - 0.15 * foreland
    const rise = t / (t + 0.037)
    return Math.max(0.01, 1000 * peakKm * rise * Math.max(0.008, lift))
  }
  const graph = wet > 0 && wet < 100 ? basins((up) => bedrock(up), radiusM, 192, true) : null
  const sediment = graph && transport(graph, radiusM)
  const erosion = graph ? vertices(graph.width, sediment.change) : () => 0
  const volcanic =
    geology === 'volcanic' && peakKm > 0 ? volcanoes(structure, landSeed, radiusM, peakKm, p, bedrock) : null
  const province =
    p.upliftPct || p.superUpliftPct || p.marginPct || p.basinPct
      ? provinces(p, sea, p.marginPct && graph ? coastField(graph) : null)
      : null
  const plains = p.deepBasinPct && peakKm ? broadBasins(p) : null
  const strikes =
    (p.impactDensity || p.craterletsPct) && peakKm ? impacts(p, radiusM, bedrock, substrate) : null
  const cracks = p.fracturePct && peakKm ? fractures(p, radiusM) : null
  const valleys = p.gorgePct && graph && peakKm ? gorges(p, graph, radiusM) : null
  function substrate(up) {
    const s = structure(up)
    const rock = bedrock(up, s)
    const delta = erosion(up)
    const [x, y, z] = up
    const hills = 0.64 * noise(115 * x, 115 * y, 115 * z) + 0.36 * noise(294 * z, 294 * x, 294 * y)
    const ramp = clamp(Math.abs(rock) / 450)
    const roughness = peakKm * (3 + 100 * s.convergence + 18 * s.rift + 9 * clamp(rock / 1800))
    const lava = volcanic?.deposit(up)
    const lavaM = lava?.height ?? 0
    const relief = hills * roughness * ramp * (rock > 0 ? 1 : 0.18)
    const regional = province?.(up, s, rock + delta + relief)
    const displacement = regional
      ? regional.upliftM + regional.orogenM - regional.subsidenceM + regional.fillM + regional.marginM
      : 0
    const base = rock + delta + lavaM + relief + displacement
    const plain = plains?.(up, s, base)
    const blanketM = lava?.blanketM ?? 0
    const shieldM = lava?.shieldM ?? 0,
      talusM = lava?.talusM ?? 0
    const substrateM = base + (plain?.depressionM ?? 0)
    const earlyM = (plain?.basaltM ?? 0) + blanketM + shieldM
    const provinceM = volcanic?.province(up, substrateM + earlyM) ?? 0
    const coverM = earlyM + provinceM
    const host = substrateM + coverM
    return {
      s,
      rock,
      delta,
      lavaM,
      host,
      plain,
      regional,
      blanketM,
      provinceM,
      shieldM,
      talusM,
      coverM,
      slump: lava?.looseM ?? 0,
    }
  }
  function sample(up) {
    const {
      s,
      rock,
      delta,
      lavaM,
      host,
      plain,
      regional,
      blanketM,
      provinceM,
      shieldM,
      talusM,
      coverM,
      slump,
    } = substrate(up)
    const impact = strikes?.sample(up, host, coverM)
    const raised = host + (impact?.heightM ?? 0)
    const valley = valleys?.sample(up, raised)
    const fracture = cracks?.sample(up)
    const ground = raised - (valley?.cutM ?? 0)
    const change = fracture?.fractureM ?? 0
    const fractureM = wet ? change : Math.max(-0.9 * Math.max(0, ground), change)
    const surface = ground + fractureM
    const looseM =
      slump +
      (regional?.fillM ?? 0) +
      (regional?.marginM ?? 0) +
      (impact?.looseM ?? 0) +
      (valley?.looseM ?? 0)
    const height = !wet ? Math.max(0.01, surface) : wet === 100 ? Math.min(-0.01, surface) : surface
    return {
      ...s,
      shell: p.shellPct * 0.01,
      fractureM,
      stain: fracture?.stain ?? 0,
      hostM: host,
      blanketM,
      provinceM,
      shieldM,
      talusM,
      craterSedimentM: impact?.sedimentM ?? 0,
      rock,
      delta,
      lavaM,
      height,
      looseM,
      ...regional,
      ...plain,
      preImpactM: impact?.preM ?? 0,
      strikeM: impact?.strikeM ?? 0,
      postImpactM: impact?.postM ?? 0,
      impactM: impact?.heightM ?? 0,
      incisionM: valley?.cutM ?? 0,
    }
  }
  return {
    sample,
    structure,
    dust: p.craterFillPct * 0.01,
    resurfacing: volcanic ? p.resurfacePct * 0.01 : 0,
    graph,
    sediment,
    sea,
    vents: volcanic?.vents ?? [],
    impacts: strikes?.records ?? [],
    gorges: valleys?.records ?? [],
    fractures: cracks?.records ?? [],
    nearbyFractures: cracks?.nearby,
    nearbyGorges: valleys?.nearby,
  }
}
