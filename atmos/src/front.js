// Local eastward density current in the warm air's frame. Only the
// mechanical displacement enters the parcel model. No imposed heat sink.
export const coldFront = 6
export const growthMinutes = 2
export const frontalAir = { solar: 0, lift: 0.15, cap: 7, rh: 76, lapse: 7.5 }
export function front(r, z, minutes = r.minutes) {
  const p = r.params
  const kelvin = p.temp + (p.liquid === 'water' ? 273.15 : 0)
  const contrast = r.contrast ?? 8
  const depth = r.layers.mixed
  const speed = Math.sqrt((p.gravity * 1000 * depth * contrast) / kelvin)
  const phase = (r.seed % 1009) * ((2 * Math.PI) / 1009)
  const x = -34 + speed * minutes * 0.06 + 4 * Math.sin(z / 13 + phase) + 1.5 * Math.sin(z / 5 - phase)
  return { x, speed, depth }
}
export function frontLift(r, site, minutes) {
  const { x, speed, depth } = front(r, site.z, minutes)
  const distance = site.x - x
  // Narrow lifting band just ahead of the nose. Weak currents displace
  // only a fraction of the mixed layer over the ten-minute interval.
  const length = 4 + 3 * depth
  const displacement = Math.min(1, (speed * 0.6) / length)
  return (
    depth *
    displacement *
    (0.65 + 0.85 * site.strength) *
    Math.exp(-0.5 * ((distance - 0.4 * length) / length) ** 2)
  )
}

// A finite travel time separates potential parcel depth from cloud depth.
// The parcel top and the available positive buoyancy bound each step.
export function growColumn(a, s, minutes) {
  const previous = a.depth ?? 0
  const speed = s.forced / 600 + 0.14 * Math.sqrt(2 * s.work)
  const ascent = minutes ? Math.min(s.top, (a.ascentM ?? 0) + growthMinutes * 60 * speed) : 0
  a.ascentM = ascent
  a.potentialKm = s.depth / 1000
  a.depth = s.depth ? Math.max(0, ascent - s.base) / 1000 : 0
  if (a.depth && a.onsetMin == null) a.onsetMin = minutes
  a.stage = !a.depth
    ? a.onsetMin == null
      ? 'Clear'
      : 'Dissipated'
    : a.depth < previous - 0.05
      ? 'Weakening'
      : a.depth < a.potentialKm * 0.97
        ? 'Growing'
        : 'Mature'
  return s.depth ? a.depth / a.potentialKm : 0
}
