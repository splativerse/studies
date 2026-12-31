// A tilt can pass over a pole and continue to the other side.
const wrap = (angle) => ((((Math.round(angle * 10000) % 3600000) + 5400000) % 3600000) - 1800000) / 10000

export function view(p, side) {
  return side === 'right' && !p.linked
    ? { longitude: p.longitudeB, latitude: p.latitudeB }
    : { longitude: p.longitude, latitude: p.latitude }
}

export function rotate(p, side, start, dx, dy) {
  const latitude = wrap(start.latitude + dy * 180)
  const longitude = wrap(start.longitude - dx * 180 * (Math.abs(start.latitude) > 90 ? -1 : 1))
  if (side === 'right' && !p.linked) return { ...p, longitudeB: longitude, latitudeB: latitude }
  return { ...p, longitude, latitude }
}

export function project([x, y, z], camera) {
  const a = (camera.longitude * Math.PI) / 180
  const tilt = (camera.latitude * Math.PI) / 180
  const f = x * Math.cos(a) + z * Math.sin(a)
  if (f * Math.cos(tilt) + y * Math.sin(tilt) < 0) return
  return [
    0.5 + 0.47 * (camera.zoom ?? 1) * (z * Math.cos(a) - x * Math.sin(a)),
    0.5 - 0.47 * (camera.zoom ?? 1) * (Math.cos(tilt) * y - Math.sin(tilt) * f),
  ]
}

// Inverse orthographic projection, returned in tile space (+Z at longitude zero).
export function terrainPoint(u, v, camera) {
  const a = (camera.longitude * Math.PI) / 180,
    t = (camera.latitude * Math.PI) / 180
  const scale = 0.47 * (camera.zoom ?? 1),
    east = (u - 0.5) / scale,
    north = (0.5 - v) / scale
  const d = Math.sqrt(Math.max(0, 1 - east ** 2 - north ** 2))
  const forward = d * Math.cos(t) - north * Math.sin(t)
  return [
    Math.sin(a) * forward + Math.cos(a) * east,
    d * Math.sin(t) + north * Math.cos(t),
    Math.cos(a) * forward - Math.sin(a) * east,
  ]
}
