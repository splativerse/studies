// Local changes to an already eroded globe. All profiles use body coordinates
// and physical scales. No pixel, requested level or view enters the seed.
import { clamp, noiseField, random } from '../../atlas/paint.js'
import { direction } from './cube.js'
import { featureIndex } from './features.js'

export const impactControls = {
  deepBasinPct: 'Broad basins',
  basaltPct: 'Basalt fill',
  craterletsPct: 'Small craters',
  impactVariety: 'Impact variety',
  preImpactPct: 'Wear before impact',
  postImpactPct: 'Wear after impact',
  craterFillPct: 'Crater sediment',
  provincePct: 'Volcanic fields',
  shieldPct: 'Giant shields',
  ventVariety: 'Vent variety',
  resurfacePct: 'Volcanic resurfacing',
  shellPct: 'Ice crust',
  fracturePct: 'Fracture density',
}
export const landformControls = {
  upliftPct: 'Continental uplift',
  superUpliftPct: 'Super uplift',
  basinPct: 'Sedimentary basins',
  marginPct: 'Margin erosion',
  gorgePct: 'Gorge incision',
  impactDensity: 'Impact density',
  wearPct: 'Local weathering',
  ...impactControls,
}
// At 100% retain the original survey of 400 major events.
export function landformLimit(id) {
  if (id === 'featureSeed') return 0xffffffff
  return id === 'impactDensity' || id === 'craterletsPct' ? 500 : 100
}
export const landformDefaults = {
  ...Object.fromEntries(Object.keys(landformControls).map((k) => [k, 0])),
  featureSeed: 0,
}

// Broad displacement and infill use the unmodified crust. All strengths
// can return to zero without retuning the original plate waterline.
export function provinces(p, sea, coast) {
  const noise = noiseField(p.landSeed ^ 0xa2c17)
  const scale = p.peakKm * 1000
  return (up, s, h) => {
    const [x, y, z] = up
    const inland = smooth((s.level - sea + 0.018) / 0.11)
    const broad = noise(x * 4 + 32, y * 4, z * 4)
    const plateau = smooth((broad + 0.15 + s.age * 0.22) / 0.85)
    const upliftM = scale * p.upliftPct * 0.0042 * plateau * inland
    // Reserve the strongest boost for closing, high-standing ranges.
    const collision = smooth((s.convergence - 0.29) / 0.48) * smooth(h / (scale * 0.68 || 1))
    const orogenM = p.superUpliftPct * 0.006 * scale * collision * inland * (0.86 + 0.28 * s.grain)
    const low = smooth(1 - h / (scale * 0.48 || 1)) * smooth(h / 120)
    const basin = smooth((0.05 - broad + 1.6 * s.foreland) / 0.73) * low * inland
    const subsidenceM = scale * p.basinPct * 0.0026 * basin
    const fillM = subsidenceM * (0.56 + 0.37 * low)
    const raised = h + upliftM + orogenM - subsidenceM + fillM
    let marginM = 0
    if (coast && Math.abs(raised) < 1300) {
      const exposure = coast(up)
      const cliffs = clamp(0.64 + 0.45 * s.grain + 0.36 * noise(x * 80, y * 80, z * 80))
      // Scour the mixed land/sea fringe and build a shallower outer shelf.
      const fringe = 4 * exposure * (1 - exposure)
      marginM =
        p.marginPct *
        0.01 *
        fringe *
        cliffs *
        smooth(1 - Math.abs(raised) / 1300) *
        (145 * bell((raised + 420) / 230) - 245 * bell(raised / 226))
    }
    return { upliftM, orogenM, subsidenceM, fillM, marginM }
  }
}
const smooth = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t))
const bell = (t) => Math.exp(-t * t)
const unit = (a) => {
  const l = Math.hypot(...a)
  return a.map((x) => x / l)
}
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

// Separate streams keep age, rim failure direction and gullies independent
// of the survey that placed a vent or an impact. Wear is a shape proxy.
export function weathering(seed, id, wearPct) {
  const rng = random(seed ^ Math.imul(id, 0x915d371b))
  return { wear: (wearPct / 100) * (0.42 + 0.58 * rng()), phase: rng() * 811, breach: rng() }
}
export function scour(noise, feature, x, y, z, d) {
  const { phase, breach } = feature
  const f = 1 / (0.025 + d)
  // Sample around the feature rather than a longitude axis. Warp across
  // the slope so neighbouring ravines merge and bend on their way out.
  const u = x * f,
    v = y * f,
    w = z * f
  const turn = noise(x * 5 + phase, y * 5, z * 5)
  const sector = smooth(1.7 * (noise(u * 1.18 + phase, v * 1.18, w * 1.18) + 0.13)) * breach
  const cut = (k) => Math.abs(noise(k * u + phase + turn, k * v + turn * 0.4, k * w))
  const channels = 0.68 * bell(cut(4) / 0.37) + 0.32 * bell(cut(10) / 0.25)
  return clamp(0.12 + sector * 0.71 + channels * 0.6) * smooth(d / 0.13)
}

// Select steep reaches of the original bedrock network. Round corners
// before carving and index the short pieces, including cross-face bends.
export function gorges(p, graph, radiusM) {
  const { width: n, heightM, areaM2, receiver } = graph
  const point = (i) => direction(Math.floor(i / (n * n)), (i % n) + 0.5, (Math.floor(i / n) % n) + 0.5, n)
  const pitch = radiusM * Math.sqrt((4 * Math.PI) / heightM.length)
  const noise = noiseField(p.landSeed ^ p.featureSeed ^ 0x313ff)
  const candidates = []
  for (let i = 0; i < receiver.length; i++) {
    const j = receiver[i]
    if (j < 0 || heightM[j] < 350 || heightM[i] - heightM[j] < 130 || areaM2[i] < 4 * pitch * pitch) continue
    const score = (heightM[i] - heightM[j]) * Math.log(1 + areaM2[i] / (pitch * pitch))
    candidates.push({ i, score })
  }
  candidates.sort((a, b) => b.score - a.score)
  const occupied = new Set(),
    records = [],
    pieces = []
  const trunk = new Int32Array(receiver.length).fill(-1)
  for (let i = 0; i < receiver.length; i++) {
    const j = receiver[i]
    if (j >= 0 && (trunk[j] < 0 || areaM2[i] > areaM2[trunk[j]])) trunk[j] = i
  }
  for (const { i } of candidates) {
    if (records.length >= 64) break
    if (occupied.has(i)) continue
    let first = i
    for (let k = 0; k < 3 && trunk[first] >= 0 && !occupied.has(trunk[first]); k++) first = trunk[first]
    const chain = []
    for (let j = first; j >= 0 && chain.length < 11 && !occupied.has(j) && heightM[j] > 190; j = receiver[j])
      chain.push(j)
    if (chain.length < 4 || !chain.includes(i)) continue
    for (const j of chain) occupied.add(j)
    const rng = random(p.landSeed ^ p.featureSeed ^ Math.imul(i, 0x40919))
    const widthM = pitch * (0.08 + 0.12 * rng())
    const depthM = (Math.min(widthM * 0.44, p.peakKm * (170 + 230 * rng())) * p.gorgePct) / 100
    const path = chain.map(point)
    const curve = []
    for (let j = 0; j < path.length - 1; j++) {
      const a = path[Math.max(0, j - 1)],
        b = path[j],
        c = path[j + 1],
        e = path[Math.min(j + 2, path.length - 1)]
      for (let k = 0; k < 5; k++) {
        const t = k / 5
        curve.push(
          unit(
            b.map(
              (v, m) =>
                v + (c[m] - v) * smooth(t) + 0.5 * t * (1 - t) * ((1 - t) * (c[m] - a[m]) - t * (e[m] - v)),
            ),
          ),
        )
      }
    }
    curve.push(path.at(-1))
    const reach = { id: i, up: curve[Math.floor(curve.length / 2)], widthM, depthM, curve }
    records.push(reach)
    for (let k = 1; k < curve.length; k++) {
      const a = curve[k - 1],
        b = curve[k],
        ab = b.map((v, j) => v - a[j])
      const length = distance(a, b)
      pieces.push({ a, ab, length, k, reach, radius: length + (1.6 * widthM) / radiusM })
    }
  }
  const near = featureIndex(
    pieces,
    (s) => s.a,
    (s) => s.radius,
  )
  function sample(up, h) {
    let cutM = 0,
      looseM = 0
    if (h <= 0) return { cutM, looseM }
    const local = near(up)
    if (!local.length) return { cutM, looseM }
    const scale = radiusM / pitch
    const [x, y, z] = up.map((q) => q * scale)
    const bend = up.map(
      (_, k) => 0.38 * noise(3 * x + k * 37, 3 * y, 3 * z) + 0.11 * noise(11 * y, 11 * x + k * 13, 11 * z),
    )
    const grain = noise(x * 28, y * 28, z * 28)
    for (const { a, ab, length, k, reach } of local) {
      const { widthM, depthM, curve } = reach
      const q = up.map((v, m) => v - a[m] + (bend[m] * widthM) / radiusM)
      const t = clamp((q[0] * ab[0] + q[1] * ab[1] + q[2] * ab[2]) / (length * length))
      const d =
        ((distance(
          q,
          ab.map((v) => v * t),
        ) *
          radiusM) /
          widthM) *
        (1 + 0.12 * grain)
      const s = k - 1 + t
      const fade = smooth(Math.min(s, curve.length - 1 - s) / 6)
      const shape = 0.69 * smooth((1 - d) / 0.78) + 0.31 * smooth((0.25 - d) / 0.19)
      const cut = Math.min(0.88 * h, depthM) * fade * shape
      if (cut > cutM) {
        cutM = cut
        looseM = cut * (0.38 * bell(d / 0.15) - 0.18)
      }
    }
    return { cutM, looseM }
  }
  return { records, sample, nearby: (up, extent) => [...new Set(near(up, extent).map((s) => s.reach))] }
}

// A basin province is fixed in body space, independent of the liquid
// budget. Broad overlapping depressions can form a single connected plain.
export function broadBasins(p) {
  const rng = random(p.landSeed ^ 0x9537a),
    noise = noiseField(p.landSeed ^ 0x986fb)
  const caps = []
  for (let i = 0; i < 16; i++) {
    const az = rng() * 2 * Math.PI
    const y = (rng() - 0.5) * 1.6
    const r = Math.sqrt(1 - y * y)
    const centre = [r * Math.sin(az), y, r * Math.cos(az)]
    caps.push({ centre, extent: (0.15 + 0.36 * rng()) ** 2 })
  }
  return (up, s, h) => {
    const [x, y, z] = up
    let edge = 0
    for (const {
      centre: [u, v, w],
      extent,
    } of caps) {
      const d = ((x - u) ** 2 + (y - v) ** 2 + (z - w) ** 2) / extent
      edge = Math.max(edge, 1 - d)
    }

    const irregular = 0.16 * noise(9 * x, 9 * y, 9 * z) + 0.22 * s.grain + 0.1 * noise(43 * z, 43 * x, 43 * y)
    const shape = clamp(0.73 * edge - 0.13 - 1.38 * s.level + irregular - 0.24 * s.convergence)
    const influence = (smooth(shape / 0.54) * p.deepBasinPct) / 100
    const depth = p.peakKm * 1000
    // Retain a raised, broken outer shoulder. A liquid body measures
    // heights from sea level. Dry ground has a positive reference datum.
    const dry = p.medium === 'none' || !p.coverage
    const datum = depth * (dry ? 0.092 : -0.48)
    const floor = datum + depth * (0.011 * s.grain + 0.014 * s.regional)
    const shoulder =
      (depth * 0.075 * bell((shape - 0.12) / 0.13) * smooth(shape / 0.11) * (1 + s.grain) * p.deepBasinPct) /
      100
    const depressionM = shoulder + influence * (Math.min(h, floor) - h) * 0.98
    const cover = (influence * smooth((shape - 0.13) / 0.44) * p.basaltPct) / 100
    const fill = Math.max(0, floor + depth * 0.091 - (h + depressionM))
    const basaltM = cover * fill
    const basalt = cover * smooth(fill / 60)
    return { depressionM, basaltM, basalt, basinMask: influence }
  }
}
