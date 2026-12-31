import {
  BufferGeometry,
  Float32BufferAttribute,
  Color,
  IcosahedronGeometry,
  Mesh,
  MeshStandardMaterial,
  Vector3 as V,
  Group,
} from 'three'
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js'
import { clamp, derive, grade, mix, stream, validate } from './model.js'

// A unit icosphere is a reusable set of directions. Weld shared corners before
// displacement so seams stay connected, even across sharp bedding boundaries.
const templates = new Map()
function directions(level) {
  if (templates.has(level)) return templates.get(level)
  const sphere = new IcosahedronGeometry(1, 2 ** level - 1)
  const a = sphere.getAttribute('position'),
    map = new Map(),
    points = [],
    indices = []
  for (let i = 0; i < a.count; i++) {
    const v = new V().fromBufferAttribute(a, i)
    const key = v
      .toArray()
      .map((x) => Math.round(x * 1e6))
      .join('/')
    if (!map.has(key)) {
      map.set(key, points.length)
      points.push(v.normalize())
    }
    indices.push(map.get(key))
  }
  sphere.dispose()
  const result = { points, indices }
  templates.set(level, result)
  return result
}

function geology(seed, p) {
  const e = derive(p),
    { r, material, origin, rounding, cracks, joint, relief, cut, scars, layers, pores, coat } = e
  const rng = stream(seed),
    noise = new SimplexNoise({ random: stream(seed ^ 0x98c62541) })
  const n = noise.noise3d.bind(noise)
  const rock = new Color(r.base),
    dark = new Color(r.dark),
    pale = new Color(r.pale),
    tint = new Color(e.w.tint)
  const form = p.form / 100
  const frequency = 2 ** ((55 - p.fabric) / 55)
  const fold = origin === 'Metamorphism',
    column = origin === 'Lava contraction',
    salt = origin === 'Evaporation'
  const rubble = origin === 'Reaccumulation',
    haze = origin === 'Haze sintering',
    dust = origin === 'Dust accretion'
  const weld = origin === 'Impact welding',
    glass = origin === 'Quenching',
    tidal = origin === 'Tidal refreezing'
  const ropes = origin === 'Rope folds',
    clinker = origin === 'Clinker breakup',
    block = origin === 'Block fracture'
  const vertical =
    2 ** ((form - 0.52) * 4.3) * (column ? 1.49 : fold ? 0.66 : origin === 'Sedimentation' ? 0.79 : 1)
  const depth = (0.54 + 0.38 * rng()) * (glass ? 0.56 : 1)
  const skew = (rng() - 0.5) * 0.38
  const planes = []

  // Clip rays by pairs of joint planes and randomly oriented fracture faces.
  const sides = column ? 6 : 4
  for (let i = 0; i < sides; i++) {
    const a = (i * Math.PI * 2) / sides + 0.15 * rng()
    planes.push([Math.cos(a), 0.14 * (rng() - 0.5), Math.sin(a), 0.8 + 0.17 * rng()])
  }
  for (let i of [-1, 1]) planes.push([0.27 * (rng() - 0.5), i, 0.21 * (rng() - 0.5), 0.81 + 0.18 * rng()])
  for (let i = 0; i < 13; i++) {
    const y = rng() * 2 - 1,
      a = rng() * 6.2832,
      b = Math.sqrt(1 - y * y)
    planes.push([
      b * Math.cos(a),
      y,
      b * Math.sin(a),
      0.79 + 0.44 * rng() + 0.23 * (1 - joint) + (column ? 0.32 : 0),
    ])
  }
  if (salt) planes.splice(6)
  const fragments = Array.from({ length: Math.round(27 * frequency) }, () => [
    rng() * 2 - 1,
    rng() * 2 - 1,
    rng() * 2 - 1,
    rng(),
  ])
  const tilt = 0.54 * (rng() - 0.5),
    phase = rng() * 6.28
  const cuts = Array.from({ length: 5 }, () => [
    rng() * 2 - 1,
    rng() * 2 - 1,
    rng() * 2 - 1,
    (rng() - 0.5) * 1.3,
  ])
  const rims = Array.from({ length: 14 }, () => {
    const v = new V(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize()
    return [v.x, v.y, v.z, 0.008 + 0.066 * rng() ** 2]
  })
  const c = new Color(),
    rust = new Color(0x9a5231),
    frost = new Color(0xcee2eb)
  const planar = column || glass || salt || block
  const texture = planar ? 0.23 : 1
  const layered = e.plates !== 'none' && !block
  const splitStrength = clamp(e.cleavage * 1.6) * clamp(1.22 - 1.5 * rounding)
  const shape = stream(seed ^ 0x4b57a)
  const split = e.plates === 'flakes',
    jagged = e.plates === 'slabs'
  const family = shape()
  const shard = family < 0.27,
    wedge = family >= 0.27 && family < 0.51,
    blocky = family > 0.77
  const thickness =
    (split ? 0.4 : jagged ? 0.85 : 0.64) *
    (blocky ? 1.65 : shard ? 0.61 : 0.77 + shape() * 0.52) *
    (1.25 - 0.65 * e.cleavage)
  const taper = wedge ? 0.57 : shard ? 0.28 : 0.04
  const width = shard ? 0.29 + shape() * 0.21 : blocky ? 1.12 : 0.73 + shape() * 0.34
  const dip = (shape() - 0.5) * (jagged ? 0.43 : 0.19)
  // Broken corners and asymmetric abutments vary across the population.
  const corners = Array.from({ length: 4 }, () => 0.42 + 0.59 * shape())
  const span = blocky ? 0.94 : 0.67 + 0.29 * shape()
  const sharpness = clamp((0.49 - rounding) * 2) * joint
  const beds = split ? 1 : jagged ? 2 : 3 + Math.floor(shape() * 3)
  const steps = Array.from({ length: beds }, () => 0.81 + 0.22 * shape())
  function vertex({ x, y, z }, positions, colors) {
    let face = 0
    for (const [a, b, d, h] of planes) face = Math.max(face, (x * a + y * b + z * d) / h)
    let radius = mix(1, 1 / face, (0.5 + 0.5 * joint) * (1 - rounding))
    const large = n(0.93 * x, 1.03 * y, z),
      medium = n(3.6 * x, 3.6 * y, 3.6 * z),
      small = n(12 * x, 12 * y, 12 * z)
    const grit = n(39 * x, 39 * y, 39 * z),
      speck = n(92 * x, 92 * y, 92 * z)
    const skin = radius
    radius *=
      1 + texture * (0.034 * large + relief * (0.48 * large + 0.15 * medium + 0.044 * small + 0.009 * grit))
    // Sand-laden wind cuts a preferred set of faces, leaving flutes.
    const windward = Math.max(0, x * 0.78 + y * 0.38 + z * 0.54)
    radius = mix(radius, Math.min(radius, 0.58 / Math.max(0.1, windward)), clamp(cut * 1.7))
    radius += cut * (0.011 * n(2 * x, 13 * y, 9 * z) - 0.13 * Math.exp(-((y + 0.38) ** 2) / 0.085)) * windward
    const birth = 1 - 0.79 * rounding
    const cloud = n(x * 2.8 * frequency, y * 2.8 * frequency, z * 2.8 * frequency)
    let fragment = 0,
      edge = 0
    if (weld || rubble) {
      let first = 20,
        second = 20
      for (const [a, b, d, value] of fragments) {
        const dist = (x - a) ** 2 + (y - b) ** 2 + (z - d) ** 2
        if (dist < first) {
          second = first
          first = dist
          fragment = value
        } else if (dist < second) second = dist
      }
      edge = clamp(1 - (second - first) * 13)
      radius += ((fragment - 0.5) * (weld ? 0.095 : 0.27) - edge * (weld ? 0.045 : 0.16)) * birth
    }
    if (haze || dust) {
      radius = mix(radius, 1, haze ? 0.83 : 0.48)
      radius += (cloud * (haze ? 0.078 : 0.16) + medium * 0.048) * birth
    }
    if (glass) radius -= 0.34 * clamp(1.3 - 2.3 * Math.hypot(x - 0.18, y + 0.22)) * Math.max(z, 0) * birth
    if (origin === 'Metal segregation')
      radius += birth * 0.026 * Math.abs(Math.sin(frequency * 19 * (x - y * 0.3 + z)))
    if (origin === 'Freezing') radius += 0.043 * birth * cloud
    if (origin === 'Frost deposition')
      radius += birth * (0.08 * y + 0.036 * Math.floor(3.8 * (y + 0.14 * large)))
    if (origin === 'Flow banding') radius += birth * 0.052 * Math.sin(24 * (y + 0.25 * Math.sin(2 * x + z)))

    if (origin === 'Slow cooling') radius += 0.045 * birth * cloud
    const ridge = Math.abs(x + 0.38 * z + 0.058 * medium)
    if (tidal)
      radius += birth * (0.19 * clamp(1 - 10 * Math.abs(ridge - 0.13)) - 0.15 * clamp(1 - ridge * 16))
    const u = x * skin,
      v = y * skin,
      w = z * skin
    const folded = fold
    const strata =
      (v +
        tilt * u +
        0.087 * w +
        (folded ? 0.32 * Math.sin(2.8 * u + 2 * w + phase) : 0.018) * large +
        0.008 * medium) *
        (18 + 13 * e.size) *
        frequency +
      phase
    const bed = Math.sin(strata) + 0.42 * Math.sin(strata * 0.44) + 0.23 * Math.sin(strata * 2.06)
    const weak = clamp(-bed * 0.86)
    radius +=
      layers * ((0.014 + (0.042 * cut + 0.027 * e.dissolve)) * bed - 0.026 * weak) * (1 - 0.7 * rounding)
    let seam = 0
    for (const [a, b, d, h] of cuts) {
      const distance = Math.abs(a * u + b * v + d * w + h + 0.034 * medium + 0.009 * small)
      seam = Math.max(seam, clamp(1 - distance / (0.018 + 0.062 * cracks)))
    }
    seam *= joint * (1 - rounding * 0.82)
    radius -= (0.022 + 0.084 * cracks) * seam
    const cavity = clamp((n(x * 4 + 4, y * 4, z * 4) + small * 0.06 - 0.29) * 1.7)
    const pit = pores * (cavity + 0.33 * clamp((n(x * 10, y * 10 + 8, z * 10) - 0.4) * 2))
    radius -= pit * 0.125
    let scar = 0
    for (const [a, b, d, h] of rims) {
      const t = (1 - a * x - b * y - d * z) / h
      if (t < 1.35) scar += h * (Math.max(0, 1 - t) * 2.8 - 0.56 * clamp(1 - Math.abs(t - 0.92) * 3))
    }
    radius = clamp(radius - scars * scar, 0.32, 1.65)
    let crease = 0
    if (clinker) {
      const splinter = Math.abs(n(2.8 * x + 0.36 * medium, 1.55 * y, 3.1 * z)) ** 0.75
      radius *= 1 + birth * (0.24 * (splinter - 0.45) + 0.084 * small + 0.028 * grit)
      crease = 1 - splinter
    }
    if (block) radius = mix(radius, 1 / face, 0.49 * joint * birth)
    let upper = 1
    if (ropes) {
      // Arcs transverse to flow. The compressed side of a fold has a
      // pinched trough. Compress the underside of the cooled lobe.
      radius = mix(radius, 1 + 0.21 * large + 0.047 * medium, 0.73)
      const across = x * radius,
        along = z * radius
      const foldPhase =
        phase +
        (17 + 10 * frequency) *
          (along + 0.29 * across ** 2 + 0.07 * Math.sin(5 * across + phase) + 0.06 * large + 0.023 * medium)
      const crest = (0.5 + 0.5 * Math.cos(foldPhase + 0.36 * Math.sin(foldPhase))) ** 0.46
      crease = (1 - crest) * clamp(y * 3)
      upper = y > 0 ? 1 + birth * (0.52 * crest + 0.05 * Math.sin(3 * foldPhase) + 0.13 * medium) : 0.19
    }
    if (!layered && !planar && sharpness > 0) {
      // Fresh chips and wedges retain their fracture faces. Progressive
      // abrasion erases corners independently of their long-axis ratio.
      radius = mix(radius, (1 + 0.018 * medium + 0.009 * small - 0.07 * seam) / face, sharpness)
    }
    if (layered) {
      // Intersect the radial mesh with a slab between two near-parallel
      // bedding planes. Recess weak seams only along its exposed sides.
      const cap = (Math.abs(y + dip * x + 0.04 * z) + taper * x) / 0.78
      const side = Math.max(
        Math.abs(x + skew * z),
        (Math.abs(z - 0.17 * x) + taper * x) / span,
        corners[0] * (x + z),
        corners[1] * (x - z),
        corners[2] * (-x + z),
        corners[3] * (-x - z),
      )
      const edge = side * (1 + (jagged ? 0.11 : 0.035) * medium + 0.017 * small)
      const plane = 1 / Math.max(cap, edge)
      const level = clamp(0.5 + (0.5 * (y + dip * x + 0.04 * z) * plane) / 0.78) * beds
      const shelf = steps[Math.min(beds - 1, Math.floor(level))]
      const lip = clamp((edge - cap + 0.18) * 4)
      const recess = clamp(1 - Math.abs(level - Math.round(level)) * 7)
      const profile = 1 + lip * (shelf - 1 - 0.14 * e.cleavage * recess)
      const erosion = splitStrength * clamp(0.72 + layers)
      radius = mix(radius, plane * profile * (1 + 0.005 * small - 0.018 * seam), erosion)
      upper *= mix(1, thickness, erosion)
      z *= mix(1, width, erosion)
    }
    positions.push(
      (x + 0.52 * skew * y) * radius,
      y * vertical * radius * upper,
      depth * z * radius * (!layered && shard ? 1 - 0.65 * sharpness : 1),
    )

    const crystal = n(19 * frequency * x, 19 * frequency * y, 19 * frequency * z)
    const grain =
      origin === 'Slow cooling'
        ? Math.round((crystal + grit * 0.34) * 3) * 0.32
        : (grit * 0.67 + speck * 0.79 + small * 0.23) * r.grain * 0.66
    const tone =
      bed * layers * (layered ? 0.26 : 0.61) + large * 0.23 + medium * 0.16 + grain * (layered ? 0.44 : 1)
    c.copy(rock).lerp(tone > 0 ? pale : dark, clamp(Math.abs(tone)))
    if (origin === 'Slow cooling' || folded)
      c.lerp(pale, 0.84 * clamp(1 - Math.abs(v - 0.29 * u + 0.18 * w + large * 0.12 + 0.024 * medium) * 18))
    if (material === 'Water ice') c.lerp(pale, clamp(0.2 + grit * 0.2 + weak * 0.28 + 0.21 * y))
    if (weld || rubble)
      c.lerp(fragment > 0.54 ? pale : dark, Math.abs(fragment - 0.54) * 1.44).lerp(dark, edge * 0.76)
    if (origin === 'Frost deposition') c.lerp(pale, clamp(0.52 + 0.32 * y + 0.13 * cloud))
    if (origin === 'Flow banding') c.lerp(dark, clamp(0.7 * Math.sin(24 * (y + 0.25 * Math.sin(2 * x + z)))))
    if (tidal) c.lerp(rust, 0.75 * clamp(1 - ridge * 9))
    if (glass) c.lerp(pale, 0.24 * clamp(Math.sin(46 * Math.hypot(x - 0.18, y + 0.22))) * Math.max(0, z))
    if (p.world === 'Mercury') c.lerp(frost, clamp(e.dissolve * cavity * 1.42))
    if (p.world === 'Pluto') c.lerp(pale, coat * clamp(1 + medium))
    c.lerp(tint, clamp(coat * (0.9 + 0.48 * medium + 0.32 * y)))
    c.multiplyScalar(
      (0.84 + 0.18 * y + (layered ? 0.46 : 1) * (0.15 * small + 0.23 * speck + 0.095 * grit)) *
        clamp(
          1 -
            0.57 * seam -
            (p.world === 'Mercury' ? 0.19 : 0.72) * pit -
            0.17 * layers * weak -
            0.8 * scars * scar,
          0.12,
          1,
        ),
    )
    if (ropes || clinker) c.multiplyScalar(1.18 - 0.69 * crease)
    colors.push(clamp(c.r), clamp(c.g), clamp(c.b))
  }
  return { vertex, e }
}

export function measure(geometry) {
  const p = geometry.attributes.position,
    idx = geometry.index.array
  let area = 0,
    volume = 0
  const a = new V(),
    b = new V(),
    c = new V(),
    normal = new V()
  for (let i = 0; i < idx.length; i += 3) {
    a.fromBufferAttribute(p, idx[i])
    b.fromBufferAttribute(p, idx[i + 1])
    c.fromBufferAttribute(p, idx[i + 2])
    normal.crossVectors(b.sub(a), c.sub(a))
    area += normal.length() / 2
    volume += a.dot(normal) / 6
  }
  return {
    area,
    volume,
    sphericity: Math.cbrt(36 * Math.PI * volume * volume) / area,
    triangles: idx.length / 3,
  }
}

export function specimen(seed, p, level = 6) {
  validate(seed, p)
  if (!Number.isInteger(level) || level < 1 || level > 6) throw Error('Detail must be 1–6')
  const { points, indices } = directions(level)
  const { vertex, e } = geology(seed, p)
  const positions = [],
    colors = []
  for (const v of points) vertex(v, positions, colors)
  const g = new BufferGeometry()
  g.setIndex(indices)
  g.setAttribute('position', new Float32BufferAttribute(positions, 3))
  g.setAttribute('color', new Float32BufferAttribute(colors, 3))
  g.computeBoundingBox()
  const dims = g.boundingBox.getSize(new V())
  const scale = p.size / 1000 / Math.max(dims.x, dims.y, dims.z)
  const center = g.boundingBox.getCenter(new V())
  g.translate(-center.x, -g.boundingBox.min.y, -center.z)
  g.scale(scale, scale, scale)
  g.computeVertexNormals()
  const surface = new MeshStandardMaterial({
    vertexColors: true,
    metalness: e.material === 'Iron nickel' ? 0.64 : 0,
    flatShading: ['Clinker breakup', 'Block fracture'].includes(e.origin),
    roughness:
      e.origin === 'Rope folds'
        ? 0.57
        : ['Water ice', 'Glass', 'Iron nickel'].includes(e.material)
          ? 0.4
          : 0.91,
  })
  const mesh = new Mesh(g, surface)
  mesh.name = e.material + ' · ' + grade(p.size)
  const data = { tool: 'Lithos', version: 1, seed, params: { ...p }, level }
  mesh.userData = data
  return mesh
}

// Non-overlapping plan-view disks enclose the footprints. Each clast rests on
// Y=0. Sorting controls the range of sizes around the reference specimen.
export function deposit(seed, p, sorting = 55, fill = 0, secondary = 'Local', fraction = 0) {
  if (![fill, fraction, sorting].every((x) => Number.isFinite(x) && x >= 0 && x <= 100))
    throw Error('Invalid deposit controls')
  const mixRng = stream(seed ^ 0x5f6ac)
  const variation = (params) => (mixRng() * 100 < fraction ? { ...params, material: secondary } : params)
  const group = new Group(),
    rng = stream(seed ^ 0x58b4b76)
  const circles = [],
    span = p.size / 1000
  for (let i = 0; i < 45; i++) {
    const size = i
      ? clamp(p.size * (0.17 + 0.76 * rng()) ** (2.3 - (2 * sorting) / 100), 0.0625, 64000)
      : p.size
    const params = i ? { ...p, size, form: clamp(p.form + (rng() - 0.5) * 40, 0, 100) } : p
    const mesh = specimen(i ? Math.floor(rng() * 2 ** 32) : seed, i ? variation(params) : params, i ? 3 : 6)
    const dims = mesh.geometry.boundingBox.getSize(new V())
    const radius = Math.hypot(dims.x, dims.z) * 0.51
    let x = 0,
      z = 0
    if (i)
      for (let j = 0; ; j++) {
        const a = rng() * Math.PI * 2,
          d = span * (0.5 + Math.sqrt(j + 1) * 0.19)
        x = Math.cos(a) * d
        z = Math.sin(a) * d
        if (circles.every((b) => Math.hypot(b.x - x, b.z - z) >= radius + b.radius)) break
      }
    circles.push({ x, z, radius })
    mesh.rotation.y = i ? rng() * Math.PI * 2 : 0
    mesh.position.set(x, 0, z)
    group.add(mesh)
  }
  // Fill the existing footprint from coarse to fine. Independent streams
  // leave the original stones in place at every density.
  const gap = stream(seed ^ 0xd76f)
  const extent = Math.max(...circles.map((c) => Math.hypot(c.x, c.z) + c.radius))
  for (let i = 0; i < Math.round(3.2 * fill); i++) {
    const size = p.size * (0.08 + 0.31 * gap() ** (1.5 - sorting / 120)) * (1 - (0.58 * i) / 320)
    if (size < 0.0625) continue
    const radius = size * 0.00072
    for (let j = 0; j < 45; j++) {
      const angle = gap() * 2 * Math.PI,
        d = Math.sqrt(gap()) * (extent - radius)
      const x = Math.sin(angle) * d,
        z = Math.cos(angle) * d
      if (circles.some((c) => Math.hypot(x - c.x, z - c.z) < c.radius + radius)) continue
      const params = variation({ ...p, size, form: clamp(p.form + (gap() - 0.5) * 50, 0, 100) })
      const mesh = specimen(Math.floor(gap() * 2 ** 32), params, 1)
      mesh.rotation.y = gap() * 2 * Math.PI
      mesh.position.set(x, 0, z)
      circles.push({ x, z, radius })
      group.add(mesh)
      break
    }
  }
  group.name = 'Deposit'
  group.userData = {
    tool: 'Lithos',
    version: 1,
    seed,
    params: { ...p },
    sorting,
    fill,
    secondary,
    fraction,
    deposit: true,
  }
  return group
}
