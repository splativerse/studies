// Post-erosion volcanic edifices. Select crossings in a fixed planet survey,
// independent of the requested tile, then bisect each actual plate contact.
import { edifice, shieldApron, volcanicFields } from './edifices.js'
import { clamp, noiseField, random } from '../../atlas/paint.js'
import { featureIndex } from './features.js'
import { weathering, scour } from './landforms.js'
import { direction } from './cube.js'

const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const bell = (t) => Math.exp(-t * t)
const smooth = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t))
export function volcanoes(structure, seed, radiusM, peakKm, p, bedrock) {
  const rng = random(seed ^ 0x729bd),
    noise = noiseField(seed ^ 0x162aa)
  const vents = [],
    profiles = new Map()
  const n = 72
  function contact(face, x, z, dx, dz, a, b) {
    if (a === b) return
    let lo = 0,
      hi = 1,
      up,
      s
    for (let i = 0; i < 10; i++) {
      const t = (lo + hi) / 2
      up = direction(face, x + t * dx, z + t * dz, n)
      s = structure(up)
      if (s.plate === a) lo = t
      else {
        hi = t
        b = s.plate
      }
    }
    const activity = Math.max(s.convergence, s.rift)
    if (activity < 0.16 || rng() > 0.28 * activity * clamp(0.58 + 1.7 * s.regional)) return
    const shield = s.rift > s.convergence
    const radius =
      Math.min(0.025, (0.005 + 0.007 * rng()) * Math.sqrt(6371000 / radiusM)) * (shield ? 1.3 : 1)
    if (vents.some((v) => distance(v.up, up) < 0.7 * (radius + v.radius))) return
    const reliefM = Math.min(
      peakKm * 1000 * (0.24 + 0.54 * rng()),
      radiusM * radius * (shield ? 0.048 : 0.105),
    )
    const rim = 0.075 + 0.1 * rng()
    const v = {
      id: ((face * (n + 1) + z) * (n + 1) + x) * 2 + dz,
      up,
      plates: [a, b],
      type: shield ? 'shield' : 'cone',
      radius,
      radiusM: radius * radiusM,
      reliefM,
      rim,
    }
    if (p.resurfacePct) v.sheetRadius = 4 * radius
    if (p.wearPct) Object.assign(v, weathering(seed ^ p.featureSeed, v.id, p.wearPct))
    if (p.ventVariety) profiles.set(v.id, edifice(v, p, noise))
    vents.push(v)
  }
  for (let f = 0; f < 6; f++) {
    const row = new Uint8Array(n + 1)
    for (let z = 0; z <= n; z++)
      for (let x = 0; x <= n; x++) {
        const plate = structure(direction(f, x, z, n)).plate
        if (x) contact(f, x - 1, z, 1, 0, row[x - 1], plate)
        if (z) contact(f, x, z - 1, 0, 1, row[x], plate)
        row[x] = plate
      }
  }
  // Keep rare, wide deposits out of the fine vent index.
  const shields = []
  if (p.shieldPct) {
    const largest = vents
      .filter((v) => v.type === 'shield')
      .sort((a, b) => b.radius - a.radius)
      .slice(0, 3)
    for (const v of largest) shields.push({ v, profile: shieldApron(v, p, radiusM, noise) })
  }
  const near = featureIndex(
    vents,
    (v) => v.up,
    (v) => v.radius,
  )
  // Regional sheets spread well beyond the cone. Keep the same vent IDs.
  const sheets = p.resurfacePct
    ? featureIndex(
        vents,
        (v) => v.up,
        (v) => v.radius * 4,
      )
    : null
  const fields = volcanicFields(p, structure, bedrock, noise)
  for (const { v } of fields) vents.push(v)
  function province(up, hostM) {
    for (const { v, profile } of fields) {
      const d = distance(up, v.up) / v.radius
      if (d < 1) return profile(up, d, hostM)
    }
    return 0
  }
  function deposit(up) {
    const local = near(up)
    let shieldM = 0,
      talusM = 0,
      height = 0,
      looseM = 0
    for (const { v, profile } of shields) {
      const chord = distance(up, v.up)
      if (chord >= v.shield.radius) continue
      const apron = profile(up, chord)
      shieldM += apron.height
      talusM += apron.looseM
    }
    for (const v of local) {
      const d = distance(up, v.up) / v.radius
      if (d >= 1) continue
      const delta = up.map((q, i) => (q - v.up[i]) / v.radius)
      if (profiles.has(v.id)) {
        const layer = profiles.get(v.id)(delta, d)
        height += layer.height
        looseM += layer.looseM
        continue
      }
      // Compatibility with the original cone and shield recipe.
      const [x, y, z] = delta
      // Coherent gullies run down the flanks. Fade the azimuthal detail
      // at the centre, then carve the bowl inside a raised rim.
      const k = 5 / (0.09 + d)
      const fluting = noise(x * k, y * k, z * k) + 0.36 * noise(3 * z * k, 3 * x * k, 3 * y * k)
      const r = d * (1 + 0.22 * fluting + 0.1 * noise(x * 9, y * 9, z * 9))
      const apron = clamp((1 - r) / (1 - v.rim)) ** (v.type === 'shield' ? 1.55 : 2.4)
      const bowl = 0.42 * (1 - smooth(r / v.rim))
      const scale = v.reliefM * smooth((1 - d) / 0.22)
      if (!v.wear) {
        height += scale * (apron - bowl)
        continue
      }
      const cut = scour(noise, v, x, y, z, d)
      const loss = v.wear * apron * (0.13 + 0.65 * cut)
      const slump = v.wear * (0.14 * bowl + 0.088 * bell((d - 0.62) / 0.21) * (0.26 + cut))
      height += scale * Math.max(0, apron - bowl - loss + slump)
      looseM += scale * slump
    }
    let blanketM = 0
    if (sheets) {
      const [x, y, z] = up
      const strength = p.resurfacePct * 0.01
      const warp = 1 + 0.24 * noise(29 * x, 29 * y, 29 * z) + 0.1 * noise(84 * z, 84 * x, 84 * y)
      for (const v of sheets(up)) {
        const r = distance(up, v.up) / (4 * v.radius)
        const thickness = strength * Math.min(570, v.reliefM * 0.42)
        blanketM += thickness * smooth((1 - r * warp) / 0.72) * smooth((1 - r) / 0.14)
      }
    }
    return { height, looseM: looseM + talusM, blanketM, shieldM, talusM }
  }
  return { vents, deposit, province }
}
