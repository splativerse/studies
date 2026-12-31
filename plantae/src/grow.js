import { growForm, specialForms } from './forms.js'
import { palmCrown } from './palm.js'
import { growMat, hosts } from './lichen.js'
import { foliageModel } from './foliage.js'
import { applyCondition } from './season.js'
import { Color, Vector3 as V } from 'three'
import { conditionDefaults, clamp, express, mix, pigments, validate } from './model.js'

const golden = 2.39996323
const up = new V(0, 1, 0)
export function randomStream(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
function around(dir, angle, azimuth) {
  const side = new V().crossVectors(dir, Math.abs(dir.y) < 0.95 ? up : new V(1, 0, 0)).normalize()
  side.applyAxisAngle(dir, azimuth)
  return side.multiplyScalar(Math.sin(angle)).addScaledVector(dir, Math.cos(angle)).normalize()
}

export function grassForm(p, env) {
  return p.forks === 0 && p.support <= 25 && p.blade <= 30 && p.blade > 0 && !p.storage && env.submerged < 0.2
}

// Coordinates in metres, Y up. A shoot is an ordered polyline with radii.
// Child shoots and blades refer to an exact parent node, even at low detail.
export function grow(seed, p, site = {}) {
  p = { ...conditionDefaults, gravity: 1, foliage: 'Automatic', ...p }
  validate(seed, p)
  const env = express(p, site.history ?? site)
  if (hosts.includes(p.extension)) return growMat(seed, p, env, randomStream)
  const {
    storage,
    succulent,
    bottle,
    swollen,
    reach,
    habit,
    branch,
    spread,
    wood,
    lift,
    blade,
    width,
    potentialEnergy: energy,
    submerged,
  } = env
  const foliage = foliageModel(p, env)
  const bladeRandom = randomStream(seed ^ 0x1ea55)
  const rand = randomStream(seed)
  const phase = rand() * Math.PI * 2
  const axes = [],
    leaves = []
  const grass = grassForm(p, env)
  const coconut = p.foliage === 'Coconut palm'
  const palm = (coconut || p.foliage === 'Fan palm') && p.extension === 'Upright'
  const cane = foliage?.name === 'Bamboo'
  const umbrella = foliage?.name === 'Acacia'
  const special = specialForms.includes(p.extension)
  const roots =
    palm || umbrella
      ? 1
      : cane
        ? 3 + Math.round(7 * (1 - habit))
        : 1 + Math.round((grass ? 31 : 12) * (1 - habit) ** 2)
  const heightFactor = clamp((Math.log10(p.stature) + 1.6) / 3.6)
  const clonal = ['Rhizome', 'Runner'].includes(p.extension)
  const vine = p.extension === 'Twining'
  const barrel = succulent ** 10 * (1 - heightFactor * 0.84)
  const aridity = (1 - env.water) * (1 - submerged)
  const green = new Color(pigments[p.pigment][1])
  if (p.pigment === 'Chlorophyll') {
    green.lerp(new Color(0x185744), clamp((0.48 - blade) * 2 + submerged * 0.8))
    green.lerp(new Color(0x879c76), clamp((1 - env.warmth) * 0.65 + (1 - heightFactor) * 0.35))
  }
  // Keep living prairie blades green until the available water runs low.
  const dry = grass && p.pigment === 'Chlorophyll' ? aridity ** 3 : aridity
  green.lerp(new Color(0xbd8435), dry * 0.68)
  const bark = green.clone().lerp(new Color(0x713f27), clamp(wood * 1.6 - 0.44))
  bark.lerp(new Color(0x35764b), clamp(succulent * 1.45)).lerp(new Color(0xb78a6b), bottle)
  const radiance = new Color(0xb7d934)
  const pine = foliage?.name === 'Pine'
  const largeCrown = foliage?.kind === 'broad' && reach > 10 && branch > 0.4
  const maxOrder = largeCrown ? 3 : branch < 0.09 ? 0 : branch < 0.32 ? 1 : branch < 0.59 ? 2 : 3

  function shoot(parent, node, order, origin, direction, length, radius, id) {
    const rng = randomStream(id)
    const index = axes.length
    const climbing = vine && order === 0
    const count = palm ? 96 : climbing ? 56 : order === 0 ? 18 : order === 1 ? 10 : 5
    const pts = [origin],
      radii = [radius]
    let dir = direction.clone()
    const wave = rng() * 6.28
    const axis = {
      parent,
      node,
      order,
      pts,
      radii,
      color: bark.clone().lerp(green, clamp(order * 0.24 + (1 - wood) * 0.44)),
    }
    if (order < 2) axis.ribs = succulent
    axes.push(axis)
    for (let i = 1; i <= count; i++) {
      const t = i / count
      const wobble =
        cane && !order
          ? 0.012
          : palm
            ? 0.006
            : (0.055 + 0.21 * (1 - wood)) * (order ? 1 : 1 - habit * 0.73) * (1 - 0.92 * storage)
      dir = around(dir, rng() * wobble, rng() * 6.28)
      if (grass) dir.y += 0.13 * (1 - t)
      if (coconut) dir.y += 0.05 * (t - 0.58)
      dir.y += order ? 0.045 * lift - 0.02 : 0.055 * (lift - 0.43) - 0.064 * t * (1 - wood)
      dir.x += submerged * 0.16 * Math.cos(t * 7 + wave)
      dir.z += submerged * 0.07 * Math.sin(t * 9 + wave)
      if (order === 1) dir.y += succulent * (i < 3 ? 0.025 : 0.54)
      dir.normalize()
      const next = pts[i - 1].clone().addScaledVector(dir, length / count)
      next.y = Math.max(next.y, Math.min(radius * (1 - 0.9 * t), (length / count) * 0.5))
      if (umbrella && order && next.y > 0.91 * reach) next.y = pts[i - 1].y + (next.y - pts[i - 1].y) * 0.22
      if (climbing) {
        const angle = t * 6 * Math.PI
        next
          .set(0.044 * (Math.cos(angle) - 1), 0.67 * t, 0.044 * Math.sin(angle))
          .multiplyScalar(length)
          .add(origin)
      }
      pts.push(next)
      const taper = (0.07 + 0.93 * (1 - t) ** 0.79) * (i === 1 && !order ? 1.09 : 1)
      const tube = 1 - 0.08 * t - 0.88 * t ** 14 + barrel * 0.8 * Math.sin(Math.PI * t)
      const swollenTrunk = 1 - 0.21 * t - 0.75 * t ** 10
      radii.push(
        cane && !order
          ? radius * (1 - 0.7 * t ** 3)
          : palm
            ? radius * (0.79 + 0.21 * Math.exp(-13 * t) + 0.04 * Math.cos(3.14159 * i))
            : radius *
              (order > 1
                ? taper
                : mix(mix(taper, tube, clamp(1.6 * succulent)), swollenTrunk, order ? 0 : bottle)),
      )
    }
    if (palm) {
      axis.color.setHex(0x89745a)
      if (foliage) palmCrown(leaves, axis, index, p, env, foliage, green, phase, rng)
      return
    }
    const capacity =
      cane && !order
        ? 34
        : umbrella && !order
          ? 13
          : pine && order === 0
            ? 60
            : order === 0
              ? (7 + 24 * habit ** 2) / Math.sqrt(roots)
              : order === 1
                ? 6
                : 3.2
    // Storage limits the number of major limbs. The fine branchlets
    // of the baobab still subdivide above its swollen trunk.
    const limbLimit = order && foliage?.name === 'Baobab' ? 1 : 1 - 0.64 * bottle
    const n =
      order < maxOrder ? Math.floor(capacity * branch * limbLimit * (1 - 0.5 * succulent) + rng() + 0.72) : 0
    const start =
      cane && !order
        ? 0.41
        : umbrella && !order
          ? 0.47
          : pine && order === 0
            ? 0.14
            : order
              ? 0.13
              : mix(0.06 + 0.32 * wood * habit, 0.84, bottle)
    const turn = wave + phase
    for (let i = 0; i < n; i++) {
      const u = (i + 0.3 + 0.38 * rng()) / n
      const j = Math.min(
        count - 1,
        Math.max(1, Math.round(count * mix(start, order ? 0.96 : 0.96 - 0.37 * succulent, u))),
      )
      const tangent = pts[j]
        .clone()
        .sub(pts[j - 1])
        .normalize()
      const angle = (0.23 + spread * 1.34) * (0.85 + 0.32 * rng()) * (1 - 0.29 * u)
      const child = around(tangent, angle, turn + i * golden + 0.39 * rng())
      child.y = mix(Math.max(child.y, -0.22), 0.12 + 0.2 * u, order ? 0 : bottle)
      if (umbrella && !order) child.y = 0.75 - 0.64 * u
      child.normalize()
      // Lateral lengths depend on position along the parent. Strong leaders
      // shorten upper branches, while weaker leaders form a rounded crown.
      const cone = pine ? 0.73 : clamp((habit - 0.72) * 3.58)
      const envelope =
        pine && !order
          ? 0.97 - 0.84 * u ** 2.5
          : mix(0.5 + 0.53 * Math.sin(u * 2.7 + 0.24), 1.01 - 0.86 * u, cone)
      const ratio =
        cane && !order
          ? 0.17 + 0.09 * rng()
          : pine && !order
            ? 0.116 + 0.071 * rng()
            : order
              ? 0.32 + 0.23 * rng()
              : (0.77 - 0.54 * habit ** 3) * (0.77 + 0.46 * rng())
      const size =
        umbrella && !order
          ? length * (0.91 - 0.6 * u) * (0.9 + 0.2 * rng())
          : length *
            (order ? ratio * envelope : mix(mix(ratio * envelope, 0.44, bottle), 0.9 - 0.47 * u, succulent))
      const arm = mix(
        Math.min(radii[j] * 0.59, size * (0.019 + 0.008 * wood)),
        radii[j] * (0.66 - 0.45 * bottle),
        order ? 0 : storage,
      )
      shoot(index, j, order + 1, pts[j], child, size, arm, rng() * 2 ** 32)
    }

    if (blade === 0 || (n > 2 && order < maxOrder - 1)) return
    const tip = !n
    const amount = climbing
      ? count
      : succulent > 0.32
        ? count * 2
        : tip
          ? Math.round((5 + energy * 8) * (1.37 - 0.52 * blade))
          : 4
    // Match the independent shoot stream in grow.comp. A neighbouring
    // shoot gaining a leaf must not reorder this shoot's spring buds.
    const seasonRank = p.deciduous ? randomStream(id ^ 0x92353) : null
    if (order && seasonRank) seasonRank() // branch condition threshold
    for (let k = 0; k < amount; k++) {
      const f = grass
        ? 0.02 + 0.85 * ((k + 1) / amount) ** 1.65
        : mix(tip || succulent > 0.32 ? 0.13 : 0.69, 1, (k + 1) / amount)
      const j = Math.ceil(f * count)
      const tangent = pts[j]
        .clone()
        .sub(pts[j - 1])
        .normalize()
      const leafDir = around(
        tangent,
        (1.46 - 0.94 * f) * (0.78 + 0.4 * rng()),
        turn + (grass ? Math.PI : golden) * k,
      )
      leafDir.y = mix(Math.max(-0.38, leafDir.y), 0.75, submerged * 0.64)
      leafDir.normalize()
      if (grass) leafDir.y = Math.max(0.96 - 0.76 * spread, leafDir.y)
      leafDir.normalize()
      const side = new V()
        .crossVectors(leafDir, Math.abs(leafDir.y) > 0.98 ? new V(1, 0, 0) : up)
        .normalize()
        .applyAxisAngle(leafDir, (rng() - 0.5) * 1.48)
      const scale = (0.65 + 0.58 * rng()) * (1.24 - 0.5 * f)
      // Tree height sets the reach of the carrier shoot, never the size of a leaf.
      const normalLen =
        Math.max(
          reach * (0.049 + 0.042 * energy) * (0.7 + 0.3 * wood),
          length * (0.32 + 0.36 * blade + 0.36 * submerged),
        ) *
        scale *
        (tip ? 1 : 0.49)
      const len = foliage
        ? foliage.length * (0.82 + 0.36 * bladeRandom())
        : vine
          ? Math.min(0.125, length * 0.097) * scale
          : mix(normalLen, reach * 0.067 * scale, clamp(2.1 * succulent))
      const color = green.clone().multiplyScalar(0.28 + rng() * 0.73 + f * 0.24)
      if (p.pigment === 'Chlorophyll') color.lerp(radiance, 0.09 * f ** 3 * rng())
      leaves.push({
        seasonRank: seasonRank?.(),
        parent: index,
        node: j,
        origin: pts[j],
        dir: leafDir,
        side,
        len,
        half: grass
          ? Math.min(0.002 + blade * 0.019, len * (0.008 + 0.056 * blade))
          : foliage
            ? len * foliage.width * 0.58
            : len * (0.035 + 0.32 * width ** 1.54 + 0.085 * wood * habit) * (1 - 0.69 * submerged),
        color,
        bend: (foliage ? 0.36 : 1) * (0.18 + 0.39 * rng()) * (1 - wood * 0.7) * (1 - 1.55 * submerged),
        twist: rng() * 2 - 1,
      })
    }
  }

  if (special) growForm(p, env, axes, leaves, green, rand, phase)
  if (clonal) {
    const pts = []
    for (let i = 0; i < roots; i++) {
      const a = phase + i * 1.4
      const point = new V(
        (i - (roots - 1) / 2) * (grass ? 0.061 : cane ? 0.113 : 0.37),
        p.extension === 'Rhizome' ? -0.03 : 0.012,
        (grass ? 0.028 : cane ? 0.08 : 0.14) * Math.sin(a),
      ).multiplyScalar(reach)
      pts.push(point)
    }
    if (roots === 1) pts.unshift(new V(-0.27 * reach, pts[0].y, 0))
    axes.push({
      kind: p.extension,
      parent: -1,
      node: 0,
      order: 0,
      pts,
      radii: pts.map(() => (grass ? 0.004 : cane ? 0.009 : 0.018) * reach),
      color: bark,
    })
  }
  for (let i = 0; !special && i < roots; i++) {
    const a = phase + golden * i
    const tilt = cane
      ? 0.04 + 0.16 * rand()
      : umbrella
        ? 0.07
        : palm
          ? coconut
            ? 0.1 + 0.32 * rand()
            : 0.045 * rand()
          : (1 - lift) * (grass ? 0.32 + 0.73 * spread : clonal ? 0.4 : 1.56) * (0.56 + 0.58 * rand())
    const dir = new V(Math.sin(tilt) * Math.cos(a), Math.cos(tilt), Math.sin(tilt) * Math.sin(a))
    const length = reach * (i === 0 ? 1 : 0.53 + 0.49 * rand())
    const radius = cane
      ? 0.011
      : grass
        ? 0.0028
        : vine
          ? Math.min(0.006, 0.011 / env.earthReach)
          : 0.006 + 0.019 * wood + 0.018 * (1 - blade) * (1 - wood) + 0.085 * swollen + 0.21 * barrel
    const j = clonal ? axes[0].pts.length - roots + i : 0
    shoot(
      clonal ? 0 : -1,
      j,
      0,
      clonal ? axes[0].pts[j] : new V(),
      dir,
      length,
      palm
        ? coconut
          ? Math.min(0.29, env.earthReach * 0.017)
          : Math.min(0.445, env.earthReach * 0.024)
        : length *
            (env.earthReach / reach) *
            radius *
            (pine
              ? 0.5
              : bottle > 0.5
                ? 0.71
                : foliage && !['Sequoia', 'Fan palm'].includes(foliage.name)
                  ? 0.68
                  : 1),
      rand() * 2 ** 32,
    )
  }
  const organs = []
  if (p.reproduction !== 'None') {
    const occupied = new Set(axes.map((a) => a.parent))
    const buds = axes.map((_, i) => i).filter((i) => !occupied.has(i))
    const pick = randomStream(seed ^ 0x8174)
    const count = Math.min(56, buds.length)
    for (let i = 0; i < count; i++) {
      const index = buds[Math.floor(((i + pick()) * buds.length) / count)]
      const { pts } = axes[index]
      const dir = pts.at(-1).clone().sub(pts.at(-2)).normalize().lerp(up, 0.52).normalize()
      if (p.reproduction === 'Seed heads') {
        // The first shoot bears a spike. Only some lateral tillers ripen.
        if (i && pick() > 0.37) continue
        organs.push({
          parent: index,
          node: pts.length - 1,
          origin: pts.at(-1),
          dir,
          size: Math.min(0.32, reach * (0.23 + 0.15 * pick())),
          turn: pick() * 2 * Math.PI,
          type: p.reproduction,
        })
        continue
      }
      const limit = p.reproduction === 'Nuts' ? 0.026 : p.reproduction === 'Berries' ? 0.009 : 0.036
      const size = Math.min(limit, reach * (0.044 + 0.11 / Math.sqrt(count))) * (0.8 + 0.4 * pick())
      if (vine && !axes[index].order) {
        for (let node = 6; node < pts.length; node += 6) {
          const angle = (node * 6 * Math.PI) / (pts.length - 1)
          const radial = new V(Math.cos(angle), 0.12, Math.sin(angle)).normalize()
          organs.push({
            parent: index,
            node,
            origin: pts[node],
            dir: radial,
            size: Math.min(limit, reach * 0.044),
            turn: angle,
            type: p.reproduction,
          })
        }
        continue
      }
      organs.push({
        parent: index,
        node: pts.length - 1,
        origin: pts.at(-1),
        dir,
        size,
        turn: pick() * 6.28,
        type: p.reproduction,
      })
    }
  }
  if (site.history) {
    const now = express(p, site)
    Object.assign(env, { water: now.water, usable: now.usable, energy: now.energy })
  }
  return applyCondition(
    { seed, parameters: { ...p }, env, axes, leaves, organs, foliage },
    randomStream(seed ^ 0x92353),
    randomStream(seed ^ 0x718af),
  )
}

// Both the atlas and the GLB use the same blade midrib and edge profile.
export function bladePoint(leaf, t, u, submerged) {
  const { origin, side, len, dir, bend, half, twist } = leaf
  const rosette = leaf.form === 'Basal rosette'
  const ribbon = leaf.form === 'Kelp'
  const profile = rosette ? 0.41 : ribbon ? 0.48 : 0.72
  const width = half * Math.sin(Math.PI * t) ** profile * (1 - (rosette ? 0.67 : 0.33) * t)
  const v = origin.clone().addScaledVector(dir, t * len)
  v.y -= bend * t * t * len
  v.x += submerged * len * 0.09 * Math.sin(t * 5) * t
  const angle = twist * t * (0.49 + 2 * submerged) + (ribbon ? 0.39 * Math.sin(t * 16) : 0)
  const lateral = side.clone().applyAxisAngle(dir, angle)
  v.addScaledVector(lateral, u * width)
  v.addScaledVector(lateral.cross(dir), width * Math.abs(u) * (0.24 + 0.12 * Math.sin(t * 8)))
  v.y = Math.max(0, v.y)
  return v
}
