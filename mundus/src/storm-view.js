import { weather } from '../../atmos/src/weather.js'
import { clamp, mix, noiseField } from '../../atlas/paint.js'
import { project } from './view.js'
import { profile } from './storms.js'

export function markers(ctx, map, camera, selected) {
  ctx.save()
  ctx.font = 'bold 0.031px system-ui'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const e of map.events) {
    const point = project(e.xyz, camera)
    if (!point) continue
    const [x, y] = point
    ctx.beginPath()
    ctx.arc(x, y, 0.025, 0, Math.PI * 2)
    ctx.fillStyle = '#081926dc'
    ctx.fill()
    if (e.slot === selected) {
      ctx.lineWidth = 0.004
      ctx.strokeStyle = '#fff7b2'
      ctx.stroke()
    }
    ctx.fillStyle = e.kind === 'low' ? '#b7eaff' : '#ffd197'
    ctx.fillText(e.kind === 'low' ? 'L' : 'H', x, y)
  }
  ctx.restore()
}

// Orthographic local patch centered on a moving system. Sample the continuous
// weather function at the requested scale, independent of the global pixels.
export function closeup(field, event, n) {
  const [x, y, z] = event.xyz,
    r = Math.hypot(x, z)
  const { at } = weather(field),
    w = {},
    grain = noiseField(field.settings.seed)
  const radius = field.settings.radiusKm
  const span = event.dropHpa
    ? event.windRadiusKm * 18
    : radius * event.scale * (event.persistent ? 2.5 * event.aspect : 1.6)
  const pixels = new Uint8ClampedArray(n * n * 4),
    last = new Float32Array(n)
  for (let row = 0; row < n; row++) {
    let previous = 0
    for (let col = 0; col < n; col++) {
      const u = (((col + 0.5) / n - 0.5) * span) / radius,
        v = ((0.5 - (row + 0.5) / n) * span) / radius
      const d = Math.sqrt(Math.max(0, 1 - u * u - v * v))
      const a = d * x - (u * z) / r - (v * y * x) / r,
        b = d * y + v * r,
        c = d * z + (u * x) / r - (v * y * z) / r
      at(a, b, c, w)
      const texture = grain(u * 900, v * 900, 0) * 0.12 + grain(u * 2100, v * 2100, 2) * 0.065
      const amount = clamp(w.cover * (1 + texture))
      const shade = 0.83 + 0.17 * amount + 0.45 * (amount - previous) + 0.25 * (amount - last[col])
      previous = last[col] = amount
      const offset = 4 * (row * n + col)
      for (let k = 0; k < 3; k++) {
        const base = field.belts?.color(w, k) ?? [10, 39, 61][k]
        const cloud = mix(245 + 5 * k, base, field.belts?.tint(w) ?? 0)
        pixels[offset + k] = mix(base, cloud * shade, amount)
      }
      pixels[offset + 3] = 255
    }
  }
  return { pixels, span }
}
export function inspector(field, event, quick) {
  const $ = (id) => document.getElementById(id)
  const panel = $('stormView')
  panel.hidden = !event
  if (!event) return
  const canvas = $('eyeMap'),
    n = quick ? 108 : 320
  const { pixels, span } = closeup(field, event, n)
  canvas.width = canvas.height = n
  canvas.getContext('2d').putImageData(new ImageData(pixels, n, n), 0, 0)
  const [x, y, z] = event.xyz
  const degrees = 180 / Math.PI
  const map = field.stormMap
  const centre = map.at(x, y, z)
  const info = [
    event.id + ' · ' + event.kind,
    (Math.asin(y) * degrees).toFixed(1) + '° lat · ' + (Math.atan2(z, x) * degrees).toFixed(1) + '° lon',
    (map.baseline + centre.anomalyHpa).toFixed(1) + ' hPa at centre',
    Math.round(span).toLocaleString('en-US') + ' km across · north up',
  ]
  if (event.dropHpa) {
    info.push(
      'Eye ' + event.eyeKm.toFixed(1) + ' km across',
      'Wind radius ' + event.windRadiusKm.toFixed(1) + ' km',
      'At radius ' + profile(event, event.windRadiusKm).windMS.toFixed(1) + ' m/s',
      'Air rotation ' +
        ((2 * Math.PI) / event.angularSpeedRadS / 3600).toFixed(2) +
        ' h · ' +
        Math.round(event.arms) +
        ' arms',
      'Core gradient ' + profile(event, event.windRadiusKm).gradient.toFixed(1) + ' hPa per 100 km',
    )
  } else if (event.persistent) {
    info.push(event.kind === 'high' ? 'Persistent anticyclone' : 'Persistent cyclone')
    info.push('Core spin ' + Math.abs(field.settings.ovalRate) + '°/h')
  } else info.push('Regional forcing only')
  $('stormReadout').innerText = info.join('\n')
}
