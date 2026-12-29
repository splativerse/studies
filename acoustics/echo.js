import { RATE } from './dsp.js'

// A 2D cut through two independently inclined planes. The gap is the shorter
// perpendicular distance from either endpoint to each plane.
const dot = (p, q) => p[0] * q[0] + p[1] * q[1]
const move = (p, v, s) => [p[0] + v[0] * s, p[1] + v[1] * s]
const diff = (p, q) => [p[0] - q[0], p[1] - q[1]]
export function geometry(p) {
  const source = [-p.range / 2, 0],
    ear = [p.range / 2, 0]
  const walls = [],
    rays = []
  if (!p.echo) return { source, ear, walls, rays }
  for (const [side, angle, gap] of [
    [1, p.slope, p.echo],
    [-1, p.tilt, p.second],
  ]) {
    if (!gap) continue
    const t = (angle * Math.PI) / 180
    const n = [-Math.sin(t), side * Math.cos(t)]
    walls.push({ n, b: gap + Math.abs((n[0] * p.range) / 2), side })
  }
  // Unfold each alternating bounce sequence, then trace it backwards.
  // Reject intersections outside the reflecting face or in the wrong order.
  for (const first of walls) {
    const steps = []
    let image = source,
      w = first
    for (let order = 1; order <= 4; order++) {
      image = move(image, w.n, 2 * (w.b - dot(image, w.n)))
      steps.push({ image, w })
      let at = ear,
        valid = true
      const points = [ear]
      for (let i = steps.length - 1; i >= 0; i--) {
        const { image: target, w: wall } = steps[i],
          v = diff(target, at)
        const t = (wall.b - dot(at, wall.n)) / dot(v, wall.n)
        if (!(t > 1e-7 && t < 1)) {
          valid = false
          break
        }
        at = move(at, v, t)
        if (walls.some((a) => dot(at, a.n) > a.b + 1e-6)) {
          valid = false
          break
        }
        points.unshift(at)
      }
      if (!valid) break
      points.unshift(source)
      const length = Math.hypot(...diff(image, ear))
      if (length > p.range + 0.00001)
        rays.push({ order, length, points, pan: points[order][1] / Math.hypot(...diff(points[order], ear)) })
      if (walls.length < 2) break
      w = walls.find((other) => other !== w)
    }
  }
  return { source, ear, walls, rays: rays.sort((a, b) => a.length - b.length) }
}

export function reflections(p, c) {
  if (!c || !p.reflect) return []
  return geometry(p).rays.map((ray) => {
    const extra = ray.length - p.range
    const gain =
      (p.range / ray.length) * (p.reflect / 100) ** ray.order * 10 ** ((-c.absorption(125) * extra) / 20)
    // Fit a single pole to the high-band loss, including a per-bounce surface loss.
    const treble = (c.absorption(4000) - c.absorption(125)) * extra + p.damping * ray.order
    const k =
      Math.min(1e8, 10 ** (Math.max(0, treble) / 10) - 1) / (2 - 2 * Math.cos((2 * Math.PI * 4000) / RATE))
    const pole = (2 * k) / (1 + 2 * k + Math.sqrt(1 + 4 * k))
    return { ...ray, gain, pole, delay: extra / c.velocity(1000) }
  })
}

// Copy the direct field once. All returns read this buffer, never other returns.
export function reflect(direct, rays) {
  if (!rays.length) return direct
  const tail = Math.ceil(Math.max(...rays.map((r) => r.delay)) * RATE) + Math.ceil(0.1 * RATE)
  const output = direct.map((s) => {
    const y = new Float32Array(s.length + tail)
    y.set(s)
    return y
  })
  const n = direct[0].length,
    mono = new Float32Array(n)
  for (let i = 0; i < n; i++) mono[i] = 0.5 * (direct[0][i] + direct[1][i])
  for (const r of rays) {
    const offset = Math.round(r.delay * RATE)
    const l = r.gain * Math.sqrt(1 - r.pan),
      right = r.gain * Math.sqrt(1 + r.pan)
    let value = 0
    for (let i = 0; i < n + Math.ceil(0.1 * RATE); i++) {
      value += (1 - r.pole) * ((i < n ? mono[i] : 0) - value)
      output[0][i + offset] += value * l
      output[1][i + offset] += value * right
    }
  }
  return output
}
