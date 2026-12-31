import { scaleGuide } from '../../scale.js'
import { continuum, extinction } from '../../atlas/spectral.js'
import { section } from '../../atlas/section.js'
import { discFraction, renderDisc, clamp, noiseField, random, blend } from '../../atlas/paint.js'
import { color } from './model.js'
import { zones, variable, wind } from './activity.js'

export function render(canvas, star, s, q, view, seed, spots, fast, nm) {
  const n = noiseField(seed),
    rnd = random(seed)
  const giant = star[0] === 'Red supergiant'
  const cut = view === 'Cutaway',
    out = view === 'Outflow'
  const v = giant ? variable(q) : { radius: 1, temp: 1, depth: 0, cooling: 1 }
  const rgb = nm ? Array(3).fill(255 * continuum(nm, star[1] * v.temp) ** 0.48) : color(star[1] * v.temp)
  const dustScale = nm ? extinction(nm) : 1
  const rough = q.rough / 100
  const zone = zones(star).map(([name, end, hex]) => ({
    name,
    end,
    color: hex.match(/[a-f0-9]{2}/gi).map((x) => parseInt(x, 16)),
  }))
  const project = section(q.opening)
  const scale = ((out ? 0.4 : 1) * (1 - rough * 0.14) * v.radius) / (giant ? 1.12 : 1)
  const phase = giant ? q.day / 350 : 0
  const dim = fast ? 216 : 490
  renderDisc(canvas, dim, (u, vv) => {
    const x = u / scale,
      y = vv / scale
    if (x * x + y * y > 1.55) return null
    const edge =
      1 +
      rough *
        (0.145 * n(x * 2, y * 2, phase) + 0.039 * n(x * 7, y * 7, phase) + 0.012 * n(23 * x, 23 * y, phase))
    const d = (x * x + y * y) / (edge * edge)
    if (d > 1) return null
    const z = Math.sqrt(1 - d)
    if (cut) {
      const mark = project(x / edge, y / edge)
      if (mark) {
        const { a, y: b, r } = mark
        const layer = zone.find((l) => r <= l.end)
        const swirl = n(9 * a, 9 * b, r * 3) + 0.45 * n(26 * a, 26 * b, 9 * r)
        const cells = layer.name.includes('onvect') || layer.name.includes('mixed')
        const grain = cells ? swirl * 0.38 : 0.08 * swirl + 0.04 * Math.cos(r * 160)
        const intensity =
          (1.14 + grain - 0.36 * r + 0.35 * Math.exp(-190 * (layer.end - r))) *
          (a < 0 ? 0.45 + (0.55 * q.opening) / 180 : 1)
        return layer.color.map((c) => c * intensity)
      }
    }
    const k = star[2] > 10 ? 4 : 38
    const large = n(2.6 * x, 2.6 * y, z * 1.6 + phase)
    const fine = n(k * x, k * y, k * z + phase) + 0.42 * n(k * 3 * x, k * 3 * y, k * 3 * z)
    const spot = clamp((n(7 * x, 7 * y, 7 * z) + 0.18 * fine - 1 + spots * 0.86) * 6)
    const patch = clamp(0.65 + 1.65 * y - 0.72 * x + 0.34 * large + 0.17 * fine)
    const intensity =
      (0.46 + 0.54 * z) *
      (1 + (0.065 + rough * 0.25) * fine + 0.6 * rough * large + 0.07 * n(x * 94, y * 94, z * 94)) *
      (1 - 0.75 * spot) *
      v.temp ** 4
    const tint = nm ? rgb : blend(rgb, [255, 97, 29], rough * clamp(0.38 - large))
    return tint.map(
      (c, i) =>
        c *
        intensity *
        (1 - patch + patch * v.cooling * Math.exp(-v.depth * (nm ? dustScale : 0.8 + 0.22 * i))),
    )
  })
  // The physical radius and the apparent disc both change with phase.
  scaleGuide(canvas.parentElement, (2 * s.R * v.radius * 695700) / (discFraction * scale), 'km')
  if (!out) return
  const ctx = canvas.getContext('2d'),
    r = (dim * discFraction * scale) / 2
  ctx.save()
  ctx.translate(dim / 2, dim / 2)
  ctx.globalCompositeOperation = 'destination-over'
  const halo = ctx.createRadialGradient(0, 0, r * 0.88, 0, 0, r * 2.3)
  halo.addColorStop(0, 'rgba(' + rgb.join(',') + ',.52)')
  halo.addColorStop(1, 'rgba(' + rgb.join(',') + ',0)')
  ctx.fillStyle = halo
  ctx.fillRect(-dim / 2, -dim / 2, dim, dim)
  const curl = Math.min(2, wind(s, q).turn * 0.9)
  const clumps = Array.from({ length: 6 }, () => rnd() * Math.PI * 2)
  for (let i = 0; i < 680; i++) {
    const jet = i < 210
    const a = jet ? clumps[i % 6] + (rnd() - 0.5) * (0.06 + rough * 0.32) : rnd() * Math.PI * 2
    const dist = (1.1 + rnd() * 1.6) * r
    const bend = (rnd() - 0.5) * 0.24 - curl
    const opacity = (0.032 + 0.11 * rnd()) * (0.56 + 0.068 * (q.loss + 18)) * (jet ? 1 + rough : 1)
    const grad = ctx.createLinearGradient(0, 0, dist * Math.cos(a + bend), dist * Math.sin(a + bend))
    grad.addColorStop(0, 'rgba(' + rgb.join(',') + ',' + opacity + ')')
    grad.addColorStop(1, 'rgba(' + rgb.join(',') + ',0)')
    ctx.strokeStyle = grad
    ctx.lineWidth = dim * (0.001 + 0.004 * rnd())
    ctx.beginPath()
    for (let j = 0; j <= 12; j++) {
      const t = j / 12,
        b = a + bend * t * t,
        d = 0.78 * r + (dist - 0.78 * r) * t
      ctx.lineTo(d * Math.cos(b), d * Math.sin(b))
    }
    ctx.stroke()
  }
  ctx.globalCompositeOperation = 'source-over'
  ctx.beginPath()
  ctx.rect(-dim / 2, -dim / 2, dim, dim)
  ctx.arc(0, 0, r * 1.03, 0, Math.PI * 2)
  ctx.clip('evenodd')
  ctx.rotate((q.tilt * Math.PI) / 180)
  ctx.strokeStyle = 'rgba(141,215,255,' + (0.24 + 0.062 * (q.field + 2)) + ')'
  ctx.lineWidth = dim * 0.0033
  for (const sign of [-1, 1])
    for (const reach of [1.15, 1.35, 1.7, 2.15]) {
      ctx.beginPath()
      for (let j = 0; j <= 90; j++) {
        const a = (j * Math.PI) / 90,
          dist = r * reach * Math.sin(a) ** 2
        ctx.lineTo(sign * dist * Math.sin(a), dist * Math.cos(a))
      }
      ctx.stroke()
    }
  ctx.restore()
}
