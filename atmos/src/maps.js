import { heightKm, pressureText, soundingStep, decks } from './decks.js'
import { planeBackground } from './receiver.js'
import { front, coldFront } from './front.js'
import { pressureFed } from './source.js'
import { cellMap } from './cell.js'
import { clamp } from './volume.js'
import { sounding, surface, elevation } from './system.js'

// Orthographic projection of axis-aligned 3D Gaussians. Horizontal/vertical
// cuts evaluate extinction through one km at the sample plane.
export function raster(scene, view, w, h, section = false) {
  if (view.site != null || scene.recipe.type === 0)
    return cellMap(scene, { ...view, site: view.site ?? 0 }, w, h, section)
  const { cx, cz, span, x, z, level, plane } = view
  const tau = new Float32Array(w * h),
    height = new Float32Array(w * h)
  const sx = w / span,
    sy = section ? h / heightKm(scene.recipe.params) : h / span
  const { params: p } = scene.recipe
  const tilt = section || plane ? 0 : ((view.tilt || 0) * Math.PI) / 180
  const cosine = Math.cos(tilt),
    sine = Math.sin(tilt)
  const aim = scene.highest / 2
  for (const g of scene.parts) {
    const dx = (g.x - cx) * sx + w / 2,
      dy = section ? h - g.y * sy : ((g.z - cz) * cosine - (g.y - aim) * sine) * sy + h / 2
    const projected = Math.hypot(g.c * cosine, g.b * sine)
    const a = g.a * sx,
      b = (section ? g.b : projected) * sy
    const off = section ? (g.z - z) / g.c : plane ? (g.y - level) / g.b : 0
    if (Math.abs(off) > 4) continue
    // Convolve with a subpixel footprint to retain unresolved towers.
    const A = Math.hypot(a, 0.45),
      B = Math.hypot(b, 0.45)
    const k =
      (g.peak *
        Math.exp(-0.5 * off * off) *
        (section || plane ? 1 / (2.506628 * g.b) : g.c / projected) *
        a *
        b) /
      (A * B)
    const altitude = Math.exp(clamp(((g.y + g.b) * cosine + (g.z - cz) * sine) * 0.85, -25, 25))
    const left = Math.max(0, Math.floor(dx - 3.75 * A)),
      right = Math.min(w, Math.ceil(dx + 3.75 * A))
    const top = Math.max(0, Math.floor(dy - 3.75 * B)),
      bottom = Math.min(h, Math.ceil(dy + 3.75 * B))
    if (left >= right || top >= bottom) continue
    for (let j = top; j < bottom; j++) {
      const v = k * Math.exp(-0.5 * ((j + 0.5 - dy) / B) ** 2)
      for (let i = left; i < right; i++) {
        const t = v * Math.exp(-0.5 * ((i + 0.5 - dx) / A) ** 2)
        const m = i + j * w
        tau[m] += t
        height[m] += t * altitude
      }
    }
  }
  const pixels = new Uint8ClampedArray(w * h * 4)
  const floor =
    view.floor && !section && !plane
      ? planeBackground(p, scene.recipe.seed, view, w, h, aim * 1000, null, scene)
      : null
  const amber = p.liquid === 'methane'
  const sun = Math.sin((p.sun * Math.PI) / 180)
  const exposure = clamp(((p.flux * 2 ** p.exposure) / 1000) ** 0.42, 0, 1.6)
  for (let i = 0; i < tau.length; i++) height[i] = Math.log(1 + height[i])
  for (let i = 0; i < tau.length; i++) {
    const t = tau[i],
      depth = plane || section ? 1 - Math.exp(-t) : Math.sqrt(t / (t + (scene.span > 300 ? 1.6 : 3.5)))
    const edge =
      (height[i + 1] || 0) - (height[i - 1] || 0) + 0.48 * ((height[i + w] || 0) - (height[i - w] || 0))
    const shade =
      0.33 +
      0.17 * sun +
      0.25 * clamp(height[i] / 11) +
      0.21 * Math.tanh(edge * clamp(1.25 * sx ** 0.72, 0.14, 14)) +
      0.16 * clamp(Math.log1p(t) / 4)
    const lum = clamp(exposure * shade)
    const ground =
      !tilt && scene.recipe.layers.relief
        ? elevation(
            scene.recipe,
            cx + ((i % w) / w - 0.5) * span,
            section ? z : cz + (Math.floor(i / w) / h - 0.5) * span,
          )
        : 0
    const bg =
      ground > 0.02 && !section
        ? [17 + ground * 16, 48 + ground * 21, 69 + ground * 5]
        : section
          ? [12, 34, 52]
          : amber
            ? [77, 49, 34]
            : [16, 46, 69]
    const color =
      section || plane
        ? [250 * clamp(0.17 * t), 174 + 50 * depth, 255 - 142 * clamp(0.1 * t)]
        : [255 * lum, 255 * lum ** 0.91, 255 * lum ** 0.74]
    for (let c = 0; c < 3; c++) {
      const base = floor ? floor[i * 3 + c] : bg[c]
      pixels[i * 4 + c] = base + (color[c] - base) * depth
    }
    pixels[i * 4 + 3] = 255
  }
  return { pixels, tau }
}

export function paintMap(canvas, scene, v, section = false) {
  const w = section ? 720 : 820,
    h = section ? 310 : 820
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  const { pixels } = raster(scene, v, w, h, section)
  ctx.putImageData(new ImageData(pixels, w, h), 0, 0)
  const r = scene.recipe
  const ceiling = heightKm(r.params)
  const u = w * (0.5 + (v.x - v.cx) / v.span)
  const angled = v.tilt && !v.plane
  const y = section
    ? h * (1 - v.level / ceiling)
    : h * (0.5 + ((v.z - v.cz) / v.span) * (angled ? Math.cos((v.tilt * Math.PI) / 180) : 1))
  function line(x1, y1, x2, y2, color = '#ffffff88', dashed = true) {
    ctx.setLineDash(dashed ? [6, 6] : [])
    ctx.lineWidth = 1.5
    ctx.strokeStyle = color
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.stroke()
  }
  function label(s, x, y, color = 'white') {
    ctx.font = '500 ' + (section ? 18 : 19) + 'px monospace'
    ctx.fillStyle = '#0a253dd6'
    ctx.fillRect(x - 4, y - 18, ctx.measureText(s).width + 9, 24)
    ctx.fillStyle = color
    ctx.fillText(s, x, y)
  }
  if (section) {
    ctx.beginPath()
    ctx.moveTo(0, h)
    for (let i = 0; i < w; i++)
      ctx.lineTo(i, h * (1 - elevation(r, v.cx + (i / w - 0.5) * v.span, v.z) / ceiling))
    ctx.lineTo(w, h)
    ctx.fillStyle = '#558679'
    ctx.fill()
    const rows = sounding(r, v.x, v.z)
    if (r.params.deck) {
      const [low, high] = decks[r.params.deck].band
      ctx.fillStyle = '#081324a8'
      for (const row of rows)
        if (row.hPa < low * 1000 || row.hPa > high * 1000)
          ctx.fillRect(0, h * (1 - row.km / ceiling), w, h / 160 + 0.5)
    }
    for (const [km, name] of [
      [r.layers.trop, pressureFed(r.params) ? 'Stable lid' : 'Tropopause'],
      [r.params.cap, 'Inversion'],
      [r.layers.mixed, 'Mixed layer'],
    ]) {
      const j = h * (1 - km / ceiling)
      line(0, j, w, j, '#8fc4e593')
      label(name + ' ' + km + ' km', 10, Math.max(20, j - 4), '#bfe2f8')
    }
    for (let i = 0; i <= 160; i += 40)
      label(
        r.params.deck ? pressureText(rows[i].hPa) : rows[i].hPa.toFixed(0) + ' hPa',
        592,
        Math.min(h - 6, Math.max(20, h * (1 - i / 160) + 5)),
      )
  } else {
    if (v.contours && !angled) {
      // Lookup layer pressure by interpolating hydrostatic columns over
      // surface pressure. The thermal sounding is uniform horizontally.
      const pressures = []
      const center = r.params.pressure
      for (let j = -150; j <= 60; j += 10) {
        const q = {
          ...r,
          params: { ...r.params, pressure: center + j },
          layers: { ...r.layers, gradient: 0, low: 0 },
        }
        pressures.push(sounding(q, 0, 0)[Math.round(v.level / soundingStep(r.params))].hPa)
      }
      const field = new Float32Array(w * h)
      let lo = Infinity,
        hi = -Infinity
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
          const f = clamp(
            (surface(r, v.cx + (i / w - 0.5) * v.span, v.cz + (j / h - 0.5) * v.span) - center + 150) / 10,
            0,
            20.999,
          )
          const k = Math.floor(f),
            p = pressures[k] + (f - k) * (pressures[k + 1] - pressures[k])
          field[i + j * w] = p
          lo = Math.min(lo, p)
          hi = Math.max(hi, p)
        }
      const step = 10 ** Math.floor(Math.log10(Math.max(0.001, (hi - lo) / 4)))
      const gap = step * Math.ceil((hi - lo) / step / 7)
      if (gap > 0.00001) {
        ctx.fillStyle = '#57c2beaa'
        for (let i = w; i < field.length; i++) {
          const k = Math.floor(field[i] / gap)
          if (k !== Math.floor(field[i - w] / gap) || (i % w && k !== Math.floor(field[i - 1] / gap)))
            ctx.fillRect(i % w, Math.floor(i / w), 1.7, 1.7)
        }
        label('Δ ' + Number(gap.toPrecision(2)) + ' hPa', 16, 32, '#94e8de')
      }
    }
    if (r.type === coldFront && (r.contrast ?? 8) > 0 && !angled && v.site == null) {
      const position = (j) => w * (0.5 + (front(r, v.cz + (j / h - 0.5) * v.span).x - v.cx) / v.span)
      ctx.setLineDash([])
      ctx.lineWidth = 3
      ctx.strokeStyle = ctx.fillStyle = '#2b78ff'
      ctx.beginPath()
      for (let j = 0; j <= h; j += 2) ctx.lineTo(position(j), j)
      ctx.stroke()
      for (let j = 24; j < h; j += 52) {
        ctx.beginPath()
        ctx.moveTo(position(j - 10), j - 10)
        ctx.lineTo(position(j) + 17, j)
        ctx.lineTo(position(j + 10), j + 10)
        ctx.fill()
      }
    }
    if (v.nodes && !angled) {
      const radius = clamp((4 * w) / v.span, 2.2, 11)
      for (const site of scene.evolution.sites) {
        const px = w * (0.5 + (site.x - v.cx) / v.span),
          py = h * (0.5 + (site.z - v.cz) / v.span)
        ctx.beginPath()
        ctx.arc(px, py, radius, 0, Math.PI * 2)
        ctx.fillStyle = site.depth ? '#ef8e34' : '#6689ac'
        ctx.fill()
        ctx.strokeStyle = '#163450'
        ctx.lineWidth = 1
        ctx.stroke()
      }
    }
    const a = ((r.params.bearing ?? 0) * Math.PI) / 180
    if (!angled) {
      ctx.save()
      ctx.translate(w - 54, 55)
      ctx.rotate(a)
      ctx.beginPath()
      ctx.moveTo(-27, -3)
      ctx.lineTo(7, -3)
      ctx.lineTo(7, -11)
      ctx.lineTo(30, 0)
      ctx.lineTo(7, 11)
      ctx.lineTo(7, 3)
      ctx.lineTo(-27, 3)
      ctx.closePath()
      ctx.fillStyle = '#ffffff'
      ctx.fill()
      ctx.restore()
    }
    const km =
      10 ** Math.floor(Math.log10(v.span / 3)) *
      (v.span / 10 ** Math.floor(Math.log10(v.span / 3)) >= 10 ? 2 : 1)
    line(23, h - 30, 23 + (w * km) / v.span, h - 30, 'white', false)
    label(km + ' km', 23, h - 44)
  }
  line(u, 0, u, h, '#ffce70')
  line(0, y, w, y, '#ffce70')
  ctx.strokeStyle = '#ffe296'
  ctx.setLineDash([])
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(u, y, 7, 0, Math.PI * 2)
  ctx.stroke()
}
