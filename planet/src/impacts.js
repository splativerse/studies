// Static impact events. All offsets are on the sphere, never in a tile chart.
import { clamp, mix, noiseField, random } from '../../atlas/paint.js'
import { featureIndex } from './features.js'
import { weathering, scour } from './landforms.js'
// Major events 0..1999. Their linked sites use 10000..29999.
const smallStart = 30000
const unit = (a) => {
  const d = Math.hypot(...a)
  return a.map((v) => v / d)
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const bell = (x) => Math.exp(-x * x)
const smooth = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t))
function tangent(up, angle) {
  const right = unit(cross(up, Math.abs(up[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]))
  return unit(cross(up, right).map((v, i) => Math.sin(angle) * v + Math.cos(angle) * right[i]))
}
function group(root, seed, p, radiusM, bedrock) {
  const rng = random(seed ^ Math.imul(root.id + 1, 0x61c88647))
  const roll = rng()
  const style =
    root.id >= smallStart || roll >= p.impactVariety * 0.006
      ? 'single'
      : roll < p.impactVariety * 0.0023
        ? 'oblique'
        : roll < p.impactVariety * 0.0038
          ? 'pair'
          : roll < p.impactVariety * 0.0048
            ? 'skip'
            : 'splash'
  const along = tangent(root.up, rng() * Math.PI * 2),
    across = cross(root.up, along)
  const pre = p.preImpactPct * 0.01 * (0.6 + 0.4 * rng()),
    age = rng(),
    post = p.postImpactPct * 0.01 * (0.52 + 0.48 * age)
  const group = [{ ...root, style, along, across, pre, post, age, event: root.id, member: 0 }]
  function add(scale, x, y) {
    const member = group.length,
      id = 10000 + root.id * 10 + member
    const up = unit(root.up.map((v, i) => v + root.radius * root.rim * (x * along[i] + y * across[i])))
    const axis = unit(cross(across, up))
    const radius = root.radius * scale
    const depthM = Math.min(
      root.depthM * scale,
      p.medium === 'none' || !p.coverage ? 0.76 * bedrock(up) : Infinity,
    )
    group.push({
      ...root,
      id,
      up,
      depthM,
      radius,
      radiusM: radius * radiusM,
      peak: false,
      style,
      member,
      event: root.id,
      along: axis,
      across: cross(up, axis),
      pre,
      post,
      phase: root.phase + member * 91,
    })
  }
  if (style === 'pair') add(0.56 + 0.33 * rng(), 1.68 + 0.39 * rng(), 0.3 * (rng() - 0.5))
  if (style === 'skip') {
    const count = 2 + Math.floor(3 * rng())
    for (let i = 1; i <= count; i++) add(0.72 ** i, (2.35 * (1 - 0.77 ** i)) / 0.23, 0.12 * i * (rng() - 0.5))
  }
  if (style === 'splash') {
    const count = 4 + Math.floor(4 * rng())
    for (let i = 0; i < count; i++) {
      const angle = ((i + rng()) * Math.PI * 2) / count,
        d = 1.55 + 1.22 * rng()
      add(0.08 + 0.18 * rng(), d * Math.cos(angle), d * Math.sin(angle))
    }
  }
  return group
}

function profile(c, offset, noise) {
  const [x, y, z] = offset,
    d = Math.hypot(x, y, z)
  if (d >= 1) return { heightM: 0, looseM: 0, r: 2 }
  const grain = noise(x * 18 + c.phase, y * 18, z * 18)
  const a = dot(offset, c.along),
    b = dot(offset, c.across)
  const oblique = c.style === 'oblique' || c.style === 'skip'
  const radial = oblique ? Math.hypot(a * 0.77, b * 1.31) : d
  const angle = Math.atan2(b, a)
  const splash = c.style === 'splash' && !c.member
  const lobes = splash
    ? 0.5 + 0.32 * Math.sin(angle * 9 + c.phase) + 0.18 * Math.sin(angle * 15 + c.phase)
    : 0
  const r = (radial / c.rim) * (1 + 0.063 * noise(x * 6 + c.phase, y * 6, z * 6) + 0.021 * grain)
  const wear = c.wear
  const cut = wear * scour(noise, c, x, y, z, d)
  const rim = bell((r - 1) / (0.104 + 0.15 * wear)) * (0.33 + 0.054 * grain) * (1 - 0.84 * cut - 0.15 * wear)
  const bowl = smooth((0.99 - r) / (0.59 + 0.21 * wear)) * (1 - 0.09 * grain)
  const peak = c.peak ? 0.54 * bell(r / 0.21) * (1 - 0.62 * wear) : 0
  const apron = smooth((r - 0.97) / 0.25) * (0.12 + 0.045 * grain) * bell((r - 1.16) / 0.47)
  const infill = bowl * wear * 0.49
  const scale = c.depthM * smooth((1 - d) / 0.24)
  const direction = oblique ? 1 + (0.65 * a) / (0.04 + d) : 1
  const blanket = apron * direction + lobes * 0.26 * bell((r - 1.28 - 0.34 * lobes) / 0.19) * smooth(r)
  return {
    r,
    heightM: scale * (rim * direction - bowl + peak + blanket + infill),
    looseM: scale * (infill + blanket - 0.24 * bowl),
  }
}

// Fixed tangent patch for one strike. Relax the old slopes first, then
// diffuse the combined ground and ejecta. Read only the unstruck ground
// while building a patch, even if a second crater overlaps its apron.
function history(c, host, noise) {
  const n = c.event >= smallStart ? 8 : 16,
    w = n + 1
  const before = new Float32Array(w * w),
    fresh = new Float32Array(w * w)
  for (let j = 0; j < w; j++)
    for (let i = 0; i < w; i++) {
      const k = j * w + i
      const up = unit(
        c.up.map((v, m) => v + c.radius * (((2 * i) / n - 1) * c.along[m] + ((2 * j) / n - 1) * c.across[m])),
      )
      before[k] = host(up)
      fresh[k] = profile(
        c,
        up.map((v, m) => (v - c.up[m]) / c.radius),
        noise,
      ).heightM
    }
  function relax(data, iterations) {
    let a = data.slice(),
      b = data.slice()
    for (let step = 0; step < iterations; step++) {
      for (let j = 1; j < n; j++)
        for (let i = 1; i < n; i++) {
          const k = j * w + i
          b[k] = 0.2 * (a[k] + a[k - 1] + a[k + 1] + a[k - w] + a[k + w])
        }
      ;[a, b] = [b, a]
    }
    return a
  }
  const aged = relax(before, 5)
  for (let k = 0; k < fresh.length; k++) fresh[k] += mix(before[k], aged[k], c.pre)
  const shared = relax(fresh, 4)
  return (offset, h, strikeM, fade) => {
    const z = Math.max(0.9, 1 + dot(offset, c.up) * c.radius)
    const x = clamp(0.5 + (0.5 * dot(offset, c.along)) / z) * n,
      y = clamp(0.5 + (0.5 * dot(offset, c.across)) / z) * n
    const i = Math.min(n - 1, Math.floor(x)),
      j = Math.min(n - 1, Math.floor(y)),
      k = j * w + i
    const read = (data) =>
      mix(mix(data[k], data[k + 1], x - i), mix(data[k + w], data[k + w + 1], x - i), y - j)
    const preM = fade * c.pre * (read(aged) - h)
    const postM = fade * c.post * (read(shared) - h - preM - strikeM)
    return { preM, postM }
  }
}
export function impacts(p, radiusM, bedrock, substrate) {
  const host = (up) => substrate(up).host
  const seed = p.landSeed ^ 0x74d1d
  const noise = noiseField(seed ^ p.featureSeed)
  const records = []
  const datum = p.deepBasinPct ? host : bedrock
  // A density change appends to the same population. The rim is inside
  // the enclosing support radius so its outer ejecta can fade to zero.
  function populate(rng, count, small) {
    for (let i = 0; i < count; i++) {
      const id = small ? smallStart + i : i
      const y = 2 * rng() - 1,
        r = Math.sqrt(1 - y * y),
        a = 2 * Math.PI * rng()
      const up = [r * Math.sin(a), y, r * Math.cos(a)]
      const radius = Math.min(
        0.067,
        (small
          ? 0.0014 + 0.005 * rng() ** 2
          : i < 400
            ? 0.003 + 0.023 * rng() ** 3
            : 0.005 + 0.018 * rng() ** 1.35) * Math.sqrt(6371000 / radiusM),
      )
      const rim = 0.44 + 0.08 * rng()
      const rimM = radius * radiusM * rim
      const peak = rimM > 11000 && rng() < 0.76
      // On dry bodies the host reserves negative heights for ocean.
      // Limit excavation relative to the local datum, keeping the peak visible.
      const limit = p.medium === 'none' || !p.coverage ? 0.76 * datum(up) : Infinity
      const depthM = Math.min(
        limit,
        Math.min(p.peakKm * 850, rimM * (0.12 + 0.14 * rng())) * (peak ? 0.68 : 1),
      )
      records.push(
        ...group(
          {
            id,
            up,
            radius,
            radiusM: radius * radiusM,
            rim,
            depthM,
            peak,
            ...weathering(seed ^ p.featureSeed, id, p.wearPct),
          },
          seed,
          p,
          radiusM,
          datum,
        ),
      )
    }
  }
  populate(random(seed), p.impactDensity * 4, false)
  populate(random(seed ^ 0xa3b01), p.craterletsPct * 20, true)
  // One eruptive episode hides older rims. Keep even buried records in
  // the catalogue. The local thickness leaves partial rims along the margin.
  const resurfaced = (p.deepBasinPct && p.basaltPct) || p.resurfacePct || p.shieldPct || p.provincePct
  const burial = (c, fill) => smooth((c.age - 0.16) / 0.25) * smooth(fill / (35 + 0.32 * c.depthM))
  for (const c of records) {
    const base = resurfaced || p.craterFillPct ? substrate(c.up) : null
    c.buried = resurfaced ? burial(c, base.coverM) : 0
    if (p.craterFillPct)
      c.floorM = base.host - c.depthM * (0.97 - 0.83 * (p.craterFillPct / 100) * smooth(c.age / 0.84))
  }
  const near = featureIndex(
    records,
    (c) => c.up,
    (c) => c.radius,
  )
  const patches = new Map()
  function sample(up, h, coverM) {
    let strikeM = 0,
      looseM = 0,
      preM = 0,
      sedimentM = 0,
      postM = 0
    for (const c of near(up)) {
      const exposed = coverM ? 1 - burial(c, coverM) : 1
      if (!exposed) continue
      const offset = up.map((v, i) => (v - c.up[i]) / c.radius)
      const fresh = profile(c, offset, noise)
      strikeM += fresh.heightM * exposed
      looseM += fresh.looseM * exposed
      let worn = h + fresh.heightM
      if (c.pre || c.post) {
        if (!patches.has(c.id)) patches.set(c.id, history(c, host, noise))
        const fade = smooth((1 - Math.hypot(...offset)) / 0.32)
        const delta = patches.get(c.id)(offset, h, fresh.heightM, fade)
        preM += delta.preM * exposed
        postM += delta.postM * exposed
        worn += delta.preM + delta.postM
      }
      // Trap loose material below a local depositional surface. Older
      // bowls retain more. Taper at the wall and never raise the rim.
      if (c.floorM !== undefined && worn < c.floorM) {
        const apron = smooth((0.95 - fresh.r) / 0.29)
        const fill =
          Math.min(c.depthM * 0.84, c.floorM - worn) *
          apron *
          exposed *
          smooth(c.age / 0.5) *
          smooth(p.craterFillPct / 60)
        sedimentM += fill
      }
    }
    postM += sedimentM
    return { sedimentM, heightM: preM + strikeM + postM, looseM: looseM + preM + postM, preM, strikeM, postM }
  }
  return { records, sample }
}
