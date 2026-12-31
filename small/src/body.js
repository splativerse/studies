import { random, blend, noiseField } from '../../atlas/paint.js'
import { shape, reliefDefaults } from './shape.js'
import { tau } from '../../atlas/field.js'

function dust(ctx, seed, x, y, activity) {
  const rand = random(seed + 1)
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  const halo = ctx.createRadialGradient(x, y, 0, x, y, 260)
  halo.addColorStop(0, '#acdefe')
  halo.addColorStop(0.42, '#49899e66')
  halo.addColorStop(1, '#205a7200')
  ctx.fillStyle = halo
  ctx.globalAlpha = activity
  ctx.fillRect(x - 260, y - 260, 520, 520)
  for (let i = 0; i < 35000; i++) {
    const t = rand(),
      ion = rand() < 0.35
    const scatter = Math.sqrt(-2 * Math.log(1 - rand())) * Math.sin(rand() * tau)
    const spread = ion ? 9 + t * 13 : 38 + t * 94
    ctx.fillStyle = ion ? '#73b7ed' : '#efd2aa'
    ctx.globalAlpha = activity * (1 - t) * 0.17
    ctx.fillRect(x + t * 790, y + scatter * spread + (ion ? 132 * t : 260 * t - 240 * t * t), 3, 3)
  }
  ctx.restore()
}

// Average area-weighted face normals in body space to soften grid edges
// without smoothing the silhouette or closing small craters.
function normals({ points, faces }) {
  const result = points.map(() => [0, 0, 0])
  for (let i = 0; i < faces.length; i += 3) {
    const a = points[faces[i]],
      b = points[faces[i + 1]],
      c = points[faces[i + 2]]
    const ux = b[0] - a[0],
      uy = b[1] - a[1],
      uz = b[2] - a[2]
    const vx = c[0] - a[0],
      vy = c[1] - a[1],
      vz = c[2] - a[2]
    for (let j = i; j < i + 3; j++) {
      const normal = result[faces[j]]
      normal[0] += uy * vz - uz * vy
      normal[1] += uz * vx - ux * vz
      normal[2] += ux * vy - uy * vx
    }
  }
  for (const n of result) {
    const length = Math.hypot(...n) || 1
    for (let i = 0; i < 3; i++) n[i] /= length
  }
  return result
}

// Keep the most recent mesh through camera, material and orbit changes.
let cachedKey, mesh
function currentMesh(seed, p) {
  const key = [seed, p.elongation, p.waist, p.rough, ...Object.keys(reliefDefaults).map((k) => p[k])].join(
    ',',
  )
  if (key !== cachedKey) {
    mesh = shape(seed, p)
    mesh.normals = normals(mesh)
    mesh.noise = noiseField(seed + 488)
    cachedKey = key
  }
  return mesh
}

export function drawBody(ctx, seed, p, activity) {
  const { width: w, height: h } = ctx.canvas
  const { points, faces } = currentMesh(seed, p)
  const origin = w * (0.5 - 0.2 * activity)
  if (activity > 0) dust(ctx, seed, origin, h / 2, activity)
  const photo = ctx.getImageData(0, 0, w, h),
    data = photo.data
  const buffer = new Float32Array(w * h).fill(-Infinity)
  const rgb = blend(
    blend(blend([178, 149, 124], [92, 87, 84], p.carbon), [181, 183, 186], p.metal),
    [191, 207, 214],
    p.ice * 0.64,
  )
  const spin = (p.spin * Math.PI) / 180
  const tilt = (p.tilt * Math.PI) / 180
  const cs = Math.cos(spin),
    ss = Math.sin(spin),
    ct = Math.cos(tilt),
    st = Math.sin(tilt)
  let halfW = 0,
    halfH = 0
  // Rotate the light into the same coordinates as the cached normals.
  const lx = -0.65 * (0.96 - 0.28),
    ly = -0.65 * (0.96 + 0.28)
  const lz = 0.39 * ct - lx * st
  const light = [lx * ct + 0.39 * st, ly * cs + lz * ss, lz * cs - ly * ss]
  const projected = points.map(([x, y, z], i) => {
    const Y = y * cs - z * ss,
      depth = z * cs + y * ss
    const X = x * ct - depth * st
    const u = 0.96 * X + 0.28 * Y,
      v = 0.96 * Y - 0.28 * X
    halfW = Math.max(halfW, Math.abs(u))
    halfH = Math.max(halfH, Math.abs(v))
    const n = mesh.normals[i]
    const dot = n[0] * light[0] + n[1] * light[1] + n[2] * light[2]
    return [u, v, depth * ct + x * st, dot]
  })
  const size = Math.min((0.416 * w) / halfW, (0.403 * h) / halfH) * (1 - 0.62 * activity)
  for (const pt of projected) {
    pt[0] = origin + size * pt[0]
    pt[1] = h / 2 + size * pt[1]
    pt[2] *= size
  }
  const n = mesh.noise
  const grain = 0.03 + 0.46 * p.rough + 0.11 * p.rubble
  function face([x, y, z, l], [bx, by, bz, bl], [cx, cy, cz, cl]) {
    const ux = bx - x,
      uy = by - y,
      uz = bz - z,
      vx = cx - x,
      vy = cy - y,
      vz = cz - z
    const nz = ux * vy - uy * vx
    if (nz < 1e-8) return
    const right = Math.min(w - 1, Math.floor(Math.max(x, bx, cx))),
      bottom = Math.min(h - 1, Math.floor(Math.max(y, by, cy)))
    for (let v = Math.max(0, Math.ceil(Math.min(y, by, cy))); v <= bottom; v++) {
      for (let u = Math.max(0, Math.ceil(Math.min(x, bx, cx))); u <= right; u++) {
        const a = ((u - x) * vy - (v - y) * vx) / nz,
          b = ((v - y) * ux - (u - x) * uy) / nz
        if (a < 0 || b < 0 || a + b > 1) continue
        const depth = z + a * uz + b * vz,
          i = v * w + u
        if (depth <= buffer[i]) continue
        buffer[i] = depth
        // Unproject to body coordinates so fine surface grain turns with the mesh.
        const sx = (u - origin) / size,
          sy = (v - h / 2) / size,
          sz = depth / size
        const X = 0.96 * sx - 0.28 * sy,
          Y = 0.28 * sx + 0.96 * sy,
          Z = sz * ct - X * st
        const r = 23 * (X * ct + sz * st),
          s = 23 * (Y * cs + Z * ss),
          t = 23 * (Z * cs - Y * ss)
        const grit = 0.38 * n(r, s, t) + 0.6 * n(3 * r, 3 * s, 3 * t) + 0.8 * n(8 * r, 8 * s, 8 * t)
        const dot = Math.max(0, l + a * (bl - l) + b * (cl - l) + grain * grit * 0.48)
        const luminance =
          (0.11 + 1.11 * Math.sqrt(dot) + 0.21 * p.metal * Math.min(1, dot) ** 14) * (1 + grain * grit * 0.59)
        for (let j = 0; j < 3; j++) data[4 * i + j] = rgb[j] * luminance
      }
    }
  }
  for (let i = 0; i < faces.length; i += 3)
    face(projected[faces[i]], projected[faces[i + 1]], projected[faces[i + 2]])
  ctx.putImageData(photo, 0, 0)
}
