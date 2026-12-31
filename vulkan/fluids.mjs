import * as air from '../atmos/src/model.js'
import { cloud } from '../atmos/src/volume.js'
import { fit, reconstruct } from '../atmos/src/gaussian.js'
import { camera, light, render, error } from '../atmos/src/render.js'
import * as water from '../hydros/src/model.js'
import { field } from '../hydros/src/field.js'
import { fitSurface, reconstruct as surface } from '../hydros/src/gaussian.js'

export const catalogs = { atmos: Object.keys(air.studies), hydros: Object.keys(water.presets) }
export function params(name, preset) {
  return name === 'atmos'
    ? { ...air.defaults, ...air.studies[preset][0], grid: 64, yaw: 0.18, pitch: 0.21, zoom: 1 }
    : { ...water.preset(preset), time: 1.2, count: 1024 }
}
export function fluids(name, preset, p, w, engine = false) {
  if (name === 'hydros') {
    water.check(p, p.seed)
    const frame = field(p, p.seed, 128).frame(p.time)
    const rows = fitSurface(frame, p, p.seed, p.count)
    const { h, foam, ice } = surface(rows, p.span, w - 1)
    const values = new Float32Array(w * w * 3)
    for (let i = 0; i < h.length; i++) values.set([h[i], foam[i], ice[i]], 3 * i)
    return {
      kernel: name,
      data: Float32Array.of(w, p.span, ...rows),
      passes: [w * w],
      scratch: 1,
      stats: { patches: p.count, span: p.span },
      values,
    }
  }
  air.check(p.seed, p)
  const n = p.grid
  if (![32, 48, 64, 80, 96].includes(n) || p.zoom <= 0 || p.zoom > 6)
    throw Error('Invalid cloud grid or zoom')
  const v = cloud(p.seed, p, n),
    kernels = fit(v, 4),
    fitted = reconstruct(v, kernels)
  const cam = camera(v, p.yaw, p.pitch, p.zoom),
    lighting = light(fitted)
  const data = new Float32Array(24 + kernels.rows.length)
  data.set([
    w,
    n,
    ...v.origin,
    ...v.step,
    (p.sun * Math.PI) / 180,
    lighting.flux,
    2 * Math.tan(cam.fov / 2),
    ...cam.eye,
    ...cam.right,
    ...cam.up,
    ...cam.back,
    lighting.warmth,
  ])
  data.set(kernels.rows, 24)
  if (engine)
    return {
      kernel: 'volume',
      data,
      values: fitted.sigma,
      passes: [kernels.count, n ** 3],
      scratch: n ** 3,
      stats: { grid: n, clouds: kernels.count },
    }
  const rgba = render(fitted, lighting, cam, w)
  const values = Float32Array.from({ length: w * w * 3 }, (_, i) => {
    const k = Math.floor(i / 3) * 4
    return (rgba[k + (i % 3)] * rgba[k + 3]) / 65025
  })
  return {
    kernel: name,
    data,
    passes: [kernels.count, n, w * w],
    scratch: 4 * n ** 3,
    stats: { clouds: kernels.count, fitAlphaMAE: error(render(v, light(v), cam, w), rgba) },
    values,
  }
}

// Both surface previews use the same diagnostic slope light. Metrics use
// the original metres, foam fraction and ice fraction.
export function waterPreview(values, w, span) {
  const rgb = new Float32Array(values.length)
  for (let k = 0; k < w * w; k++) {
    const x = k % w,
      z = Math.floor(k / w),
      j = k * 3
    const dx = ((values[j + (x === w - 1 ? 0 : 3)] - values[j - (x ? 3 : 0)]) * (w - 1)) / span / 2
    const dz = ((values[j + (z === w - 1 ? 0 : 3 * w)] - values[j - (z ? 3 * w : 0)]) * (w - 1)) / span / 2
    const l = Math.max(0, (0.55 + 0.6 * dx + 0.58 * dz) / Math.hypot(dx, 1, dz))
    const spec = Math.pow(l, 16),
      f = values[j + 1],
      ice = values[j + 2]
    rgb.set(
      [
        0.11 * l + 0.7 * spec + 0.65 * ice + f,
        0.62 * l + 0.6 * spec + 0.44 * ice + f,
        0.84 * l + 0.45 * spec + 0.4 * ice + f,
      ],
      j,
    )
  }
  return rgb
}
