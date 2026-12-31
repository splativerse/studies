import { specimen } from '../lithos/src/rock.js'
import { stream } from '../lithos/src/model.js'

// Orthographic rays and a common diffuse diagnostic. The mesh, samples and
// normals stay in object space. The sample budget is independent of face count.
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const sub = (a, b) => a.map((x, i) => x - b[i])
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a) => {
  const len = Math.hypot(...a)
  return a.map((v) => v / len)
}
const mix = (a, b, c, u, v) => a.map((x, i) => x + (b[i] - x) * u + (c[i] - x) * v)
function shade(normal, color) {
  const l = 0.18 + 0.82 * Math.max(0, dot(normal, [-0.48, 0.8, 0.36]))
  return color.map((x) => Math.sqrt(x * l))
}
export function rock(p, w, engine = false) {
  if (!Number.isInteger(p.count) || p.count < 100 || p.count > 500000 || p.zoom <= 0 || p.zoom > 5)
    throw Error('Invalid surface budget or zoom')
  const g = specimen(p.seed, p, p.level).geometry
  const { position, normal, color } = g.attributes
  const a = Math.cos(p.yaw),
    b = Math.sin(p.yaw),
    c = Math.cos(p.pitch),
    s = Math.sin(p.pitch)
  const right = [a, 0, -b],
    down = [b * s, -c, a * s],
    eye = [b * c, s, a * c]
  const origin = engine ? [0, 0, 0] : [0, g.boundingBox.max.y / 2, 0],
    span = ((p.size / 1000) * 1.45) / p.zoom
  const project = (v) => [dot(v, right), dot(v, down), dot(v, eye)]
  const vertices = Array.from({ length: position.count }, (_, i) => {
    const get = (attr) => Array.from(attr.array.subarray(3 * i, 3 * i + 3))
    const pos = sub(get(position), origin)
    return { pos, n: get(normal), rgb: get(color), view: project(pos) }
  })
  const index = g.index.array,
    faces = [],
    meshRGB = new Float32Array(w * w * 3)
  const depth = new Float32Array(w * w).fill(-Infinity)
  let area = 0
  for (let i = 0; i < index.length; i += 3) {
    const A = vertices[index[i]],
      B = vertices[index[i + 1]],
      C = vertices[index[i + 2]]
    const face = cross(sub(B.pos, A.pos), sub(C.pos, A.pos))
    const size = Math.hypot(...face) / 2
    if (!size) continue
    area += size
    faces.push({ A, B, C, n: unit(face), end: area })
    if (engine) continue
    const [x, y, z] = A.view,
      [dx, dy, dz] = sub(B.view, A.view),
      [ex, ey, ez] = sub(C.view, A.view)
    const det = dx * ey - dy * ex
    if (det >= 0) continue
    const px = (v) => Math.max(0, Math.min(w, Math.ceil((v / span + 0.5) * w - 0.5)))
    const left = px(x + Math.min(0, dx, ex)),
      end = px(x + Math.max(0, dx, ex))
    for (let r = px(y + Math.min(0, dy, ey)); r < px(y + Math.max(0, dy, ey)); r++)
      for (let col = left; col < end; col++) {
        const X = ((col + 0.5) / w - 0.5) * span - x,
          Y = ((r + 0.5) / w - 0.5) * span - y
        const u = (X * ey - Y * ex) / det,
          v = (Y * dx - X * dy) / det,
          j = r * w + col
        const hit = z + u * dz + v * ez
        if (u < 0 || v < 0 || u + v > 1 || hit <= depth[j]) continue
        depth[j] = hit
        meshRGB.set(shade(unit(mix(A.n, B.n, C.n, u, v)), mix(A.rgb, B.rgb, C.rgb, u, v)), 3 * j)
      }
  }
  // Stratify on cumulative physical area. Keep separate geometric and
  // shading normals so interpolation cannot rotate the actual footprint.
  const count = p.count,
    sigma = 0.88 * Math.sqrt(area / count),
    rand = stream(p.seed)
  const data = new Float32Array(12 + count * 12)
  data.set([w, span, sigma, ...right, ...down, ...eye])
  let f = 0
  for (let i = 0; i < count; i++) {
    const at = ((i + rand()) * area) / count
    while (faces[f].end < at) f++
    const { A, B, C, n } = faces[f],
      t = Math.sqrt(rand()),
      u = t * rand(),
      v = t - u
    data.set(
      [
        ...mix(A.pos, B.pos, C.pos, u, v),
        ...n,
        ...unit(mix(A.n, B.n, C.n, u, v)),
        ...mix(A.rgb, B.rgb, C.rgb, u, v),
      ],
      12 + i * 12,
    )
  }
  if (engine) {
    data[0] = area / count
    const values = new Float32Array(count * 22)
    for (let i = 0; i < count; i++) {
      const j = 12 + i * 12,
        k = i * 22
      values[k] = data[0]
      values.set(data.subarray(j, j + 3), k + 1)
      const [x, y, z] = data.subarray(j + 3, j + 6)
      const nn = [x * x, x * y, x * z, y * y, y * z, z * z]
      values.set(
        nn.map((v, c) => sigma ** 2 * ([1, 0, 0, 1, 0, 1][c] - v)),
        k + 4,
      )
      values.set(
        nn.map((v) => (area / count) * v),
        k + 10,
      )
      values.set(data.subarray(j + 6, j + 12), k + 16)
    }
    return {
      kernel: 'surface',
      data,
      values,
      passes: [count],
      scratch: 1,
      stats: { areaM2: area, splats: count, triangles: faces.length },
    }
  }
  const values = surface(data, project, w, span, sigma)
  let lost = 0,
    extra = 0,
    shared = 0,
    sum = 0
  for (let j = 0; j < w * w; j++) {
    const mesh = depth[j] > -Infinity,
      fit = values[3 * w * w + j] >= 0.5
    if (mesh && fit) shared++
    else if (mesh) lost++
    else if (fit) extra++
    for (let k = j * 3; k < j * 3 + 3; k++) sum += (meshRGB[k] - values[k]) ** 2
  }
  return {
    kernel: 'lithos',
    data,
    values,
    meshRGB,
    passes: [count, count, w * w],
    scratch: w * w * 6,
    stats: {
      triangles: faces.length,
      splats: count,
      sigmaM: sigma,
      spanM: span,
      lost,
      extra,
      fitIoU: shared / Math.max(1, shared + lost + extra),
      fitRMSE: Math.sqrt(sum / meshRGB.length),
    },
  }
}

function surface(data, project, w, span, sigma) {
  const values = new Float32Array(4 * w * w),
    weight = new Float32Array(w * w)
  const front = new Float32Array(w * w).fill(-Infinity)
  const pixel = span / w,
    r = (1.85 * sigma) / pixel
  for (let pass = 0; pass < 2; pass++)
    for (let j = 12; j < data.length; j += 12) {
      const [nx, ny, nz] = project(data.subarray(j + 3, j + 6))
      if (nz <= 0.001) continue
      const [x, y, z] = project(data.subarray(j, j + 3)),
        cx = x / pixel + w / 2 - 0.5,
        cy = y / pixel + w / 2 - 0.5
      const color = shade(data.subarray(j + 6, j + 9), data.subarray(j + 9, j + 12))
      for (let b = Math.max(0, Math.ceil(cy - r)); b < Math.min(w, cy + r); b++)
        for (let a = Math.max(0, Math.ceil(cx - r)); a < Math.min(w, cx + r); a++) {
          const dx = (a - cx) * pixel,
            dy = (b - cy) * pixel,
            dz = -(dx * nx + dy * ny) / nz
          const q = (dx * dx + dy * dy + dz * dz) / (sigma * sigma),
            k = b * w + a
          if (q > 1.85 * 1.85) continue
          if (pass === 0) {
            front[k] = Math.max(z + dz - 0.45 * sigma * q, front[k])
            values[3 * w * w + k] += Math.exp(-0.5 * q)
          } else if (z + dz - 0.45 * sigma * q >= front[k] - 0.5 * sigma) {
            const g = Math.exp(-0.5 * q)
            weight[k] += g
            for (let i = 0; i < 3; i++) values[3 * k + i] += g * color[i]
          }
        }
    }
  for (let k = 0; k < w * w; k++) {
    const coverage = Math.min(1, values[3 * w * w + k] / 1.75)
    values[3 * w * w + k] = coverage
    for (let c = 0; c < 3; c++) values[3 * k + c] *= coverage / (weight[k] || 1)
  }
  return values
}
