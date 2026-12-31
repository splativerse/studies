import { ringLayout } from '../../atmos/src/flow.js'
import { bulk } from '../../atmos/src/bulk.js'
import { stream } from '../../atmos/src/volume.js'
import { noiseField, clamp, mix } from '../../atlas/paint.js'

// Approximate visible colors for thin and thick haze in each deck family.
// A planet keeps its palette when weather changes. No RGB enters a parcel.
const ramps = {
  jovian: [
    [
      [98, 38, 24],
      [208, 130, 65],
      [255, 240, 205],
    ],
    [
      [88, 43, 50],
      [174, 117, 104],
      [244, 234, 223],
    ],
  ],
  saturn: [
    [
      [140, 91, 50],
      [219, 170, 100],
      [255, 238, 189],
    ],
    [
      [117, 91, 87],
      [191, 159, 129],
      [255, 247, 217],
    ],
  ],
  uranus: [
    [
      [26, 92, 92],
      [67, 166, 161],
      [179, 236, 217],
    ],
    [
      [41, 84, 139],
      [90, 150, 196],
      [177, 214, 244],
    ],
  ],
  neptune: [
    [
      [11, 38, 91],
      [32, 103, 176],
      [94, 179, 229],
    ],
    [
      [28, 24, 87],
      [60, 86, 171],
      [144, 169, 231],
    ],
  ],
}
function palette(p) {
  const rng = stream(p.chemistrySeed ^ 0x6565)
  const hue = rng(),
    opacity = rng()
  const [a, b] = ramps[p.medium]
  const [low, mid, high] = a.map((stop, i) => stop.map((v, k) => mix(v, b[i][k], hue)))
  const pivot = 0.28 + 0.25 * opacity
  const phase = rng() * 2 * Math.PI
  const contrast = p.bandContrast / 100
  const uniform = mid.map((v, k) => mix(v, high[k], 0.3))
  function color(w, k) {
    const t = clamp(w.belt + (w.pigment - 0.5) * 0.25 + 0.14 * Math.cos(phase + w.bandPhase * 0.42))
    const value = t < pivot ? mix(low[k], mid[k], t / pivot) : mix(mid[k], high[k], (t - pivot) / (1 - pivot))
    return mix(uniform[k], value, contrast)
  }
  return { high, color, contrast }
}

// Reference Rhines length divided by radius. Use a fraction of the
// column's thermal speed as an eddy speed, independent of planet size.
// The existing circulation solver expresses jets in radii per tick.
export function belts(p, reference) {
  const density = bulk(reference).density
  const speed = 0.13 * Math.sqrt(((reference.pressure * 100) / density) * Math.max(0.1, Math.abs(p.jet)))
  const omega = (2 * Math.PI) / (p.dayHours * 3600)
  const angle = Math.min(0.25, Math.max(0.035, Math.sqrt(speed / (2 * omega * p.radiusKm * 1000))))
  const noise = noiseField(p.seed ^ 0x501a7)
  const mixing = p.mixing
  const rings = p.jets === 'rings' ? ringLayout(p) : null
  const phaseAt = rings?.phase ?? ((y) => 5.6 * p.bands * y)
  const strip = {}
  // A short rotation period and large radius favour long zonal streaks.
  // Use the local tangent wind so slow zones and polar cells keep more curl.
  const rotation = omega * p.radiusKm * 1000
  const smear = Math.tanh(rotation / (45 * speed)) * clamp(mixing)
  const zoom = 1 / (1 + smear * 3)
  // Evaluate adjacent rings at their own absolute phases and mix the
  // samples. Interpolating rates before rotation would wind the boundary
  // into ever finer threads on a long seek.
  function streak(x, z, across, strength, stretch, detail, angle, out) {
    const c = Math.cos(angle),
      s = Math.sin(angle)
    const u = c * x + s * z,
      v = c * z - s * x
    out.roll = noise(u, 1.6 * across, v) + 0.4 * noise(2 * u, 3 * across, 2 * v)
    const h = across + strength * (out.roll * (0.54 - 0.34 * stretch) + 0.32 * detail * (1 - stretch))
    out.threads = noise(1.7 * u, 6 * h, 1.7 * v) + 0.5 * noise(4 * u, 14 * h, 4 * v)
  }
  const first = {},
    second = {}
  function at(u, b, a, y, w, tick) {
    // Sample the same displaced air mass as the humidity field. Strong
    // shear folds the edges farther, with finer threads inside each belt.
    const east = Math.cos((w.bearing * Math.PI) / 180) * w.wind
    const flow = Math.tanh((0.6 * east) / speed)
    const stretch = smear * (0.49 + 0.51 * Math.abs(flow))
    const x = (u * zoom) / angle,
      z = (a * zoom) / angle,
      h = b / angle
    const strength = mixing * (0.38 + 0.62 * clamp(w.shear / 4))
    const across = mix(h, y / angle, stretch * 0.84)
    const time = tick * p.drift
    if (rings) rings.sample(y, strip)
    const blend = rings ? strip.blend : 0
    const rate = rings ? (blend === 1 ? strip.right : strip.left) : 0.012
    streak(x, z, across, strength, stretch, w.detail, rate * time, first)
    let { roll, threads } = first
    if (blend > 0 && blend < 1) {
      streak(x, z, across, strength, stretch, w.detail, strip.right * time, second)
      roll = mix(roll, second.roll, blend)
      threads = mix(threads, second.threads, blend)
    }
    // Stretch the fine humidity detail before saturation, so the parcel,
    // upper outflow and preview all see the same streaks.
    w.detail = mix(w.detail, 0.75 * roll + 0.6 * threads, stretch)
    const plume = 0.52 * roll + 0.3 * threads + 0.18 * w.detail
    const fold = angle * Math.tanh((b - y) / angle)
    const phase = phaseAt(y + strength * (0.36 * fold * (1 - stretch) + angle * 0.48 * plume))
    w.bandPhase = phase
    const stripes = -Math.cos(phase)
    w.belt = clamp(
      0.67 +
        0.12 * flow +
        0.26 * stripes +
        0.09 * Math.sin(phase * 2.5) +
        strength * (0.21 * plume + 0.055 * threads),
    )
    w.pigment = clamp(0.45 + 0.28 * Math.sin(phase * 1.6 + roll) + 0.32 * plume)
    w.detail += 0.45 * strength * plume
  }
  function oval(x, y, z, w, events, tick) {
    for (const e of events) {
      const [i, j, k] = e.xyz
      const east = i * z - k * x
      const dot = x * i + y * j + z * k
      const t = Math.max(0, (2 * (1 - dot) - e.stretch * east * east) / (e.scale * e.scale))
      if (t >= 1) continue
      // Differential turn around the same elliptical pressure contours.
      // Keep a fixed radial twist and rotate at an absolute phase on seek.
      const scale = e.scale * Math.hypot(i, k)
      const u = east / (scale * e.aspect),
        v = (y - j * dot) / scale
      const turn = e.spin * (12 * t + tick)
      const c = Math.cos(turn),
        s = Math.sin(turn)
      const a = u * c - v * s,
        b = v * c + u * s
      const swirl = noise(3 * a, 3 * b, 4) + 0.4 * noise(11 * a, 11 * b, 3)
      const rim = 4 * t * (1 - t)
      const core = (1 - t) ** 2
      w.detail += (0.65 + 0.55 * swirl) * rim + (e.kind === 'high' ? -0.85 : 0.85) * core
      w.belt = clamp(mix(w.belt, 0.27 + 0.15 * swirl, core) + rim * (0.19 + 0.13 * swirl))
      w.pigment = mix(w.pigment, 0.18, core)
      w.stormId = e.id
      return
    }
    delete w.stormId
  }
  // Resolve progressively finer filaments in the orbital preview. Sample
  // both adjacent jet phases just as in the coarse field. These are optical
  // fluctuations only, so changing camera scale never moves an event.
  function filaments(x, y, z, w, tick, resolution) {
    if (resolution < 530 || !mixing || !p.bandContrast) return 0
    if (rings) rings.sample(y, strip)
    const blend = rings ? strip.blend : 0
    function trace(rate) {
      const turn = rate * tick * p.drift,
        c = Math.cos(turn),
        s = Math.sin(turn)
      const a = 85 * (c * x + s * z),
        b = 85 * (c * z - s * x)
      let h = 260 * y + 2.8 * w.detail
      let fine = 0
      for (let scale = 1; scale < 81; scale *= 3) {
        const fade = clamp(resolution / (520 * scale) - 1)
        if (!fade) break
        const curl = noise(a * scale, h, b * scale)
        h += 0.68 * curl
        fine += (fade * (curl + 0.58 * noise(a * scale * 1.4, h * 2, b * scale * 1.4))) / scale ** 0.28
        h *= 3
      }
      return fine
    }
    const first = trace(rings ? strip.left : 0.012)
    const value = blend ? mix(first, trace(strip.right), blend) : first
    return value * mixing * Math.sqrt(p.bandContrast / 100) * (13 + 10 * clamp(w.shear / 4))
  }
  return {
    filaments,
    at,
    oval,
    angle,
    mixing,
    ...palette(p),
    tint: (w) => (p.cloudTint / 100) * (0.65 + 0.35 * w.pigment),
  }
}
