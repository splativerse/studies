import { clamp } from '../../atlas/paint.js'

const land = [
  [189, 181, 122],
  [108, 141, 98],
  [68, 109, 85],
  [113, 128, 88],
  [169, 147, 108],
  [191, 168, 139],
  [219, 211, 192],
  [255, 252, 238],
]
const sea = [
  [76, 191, 182],
  [32, 133, 151],
  [19, 93, 128],
  [15, 65, 97],
  [11, 42, 73],
  [7, 29, 51],
]
const changes = [
  [19, 31, 41],
  [53, 114, 132],
  [102, 220, 212],
]
const down = [
  [19, 31, 41],
  [168, 82, 43],
  [255, 197, 108],
]

// A single height range and lighting scale per window, shared by both
// resolutions. Never normalize a tile by its own minimum or maximum.
export function paint(c, { w, h, data }, low, high, diff = false, tint = null) {
  const img = c.createImageData(w, h)
  const rx = 1 / Math.max(0.001, high - Math.max(0, low)),
    rz = 1 / Math.max(0.001, Math.min(high, 0) - low)
  const gain = (w / Math.max(0.001, high - low)) * (w === 720 ? 0.05 : 0.36)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * (w + 1) + x,
        k = (y * w + x) * 4
      const a = data[i],
        b = data[i + 1],
        d = data[i + w + 1],
        e = data[i + w + 2],
        value = (a + b + d + e) / 4
      let palette,
        t,
        light = 1
      if (diff) {
        palette = value > 0 ? changes : down
        t = Math.sqrt(clamp(Math.abs(value) / Math.max(0.000001, high)))
      } else {
        const wet = value <= 0
        palette = wet ? sea : land
        t =
          clamp(wet ? (Math.min(high, 0) - value) * rz : (value - Math.max(0, low)) * rx) **
          (wet ? 0.72 : 0.8)
        const dx = ((b - a + e - d) * gain) / 2,
          dz = ((d - a + e - b) * gain) / 2
        light = 0.55 + 0.66 * Math.max(-0.44, (0.76 + 0.5 * dx + 0.4 * dz) / Math.hypot(1, dx, dz))
        if (wet) light = 0.72 + 0.28 * light
        if (Math.min(a, b, d, e) <= 0 && Math.max(a, b, d, e) > 0) {
          palette = [
            [224, 229, 191],
            [224, 229, 191],
          ]
          light = 1
        }
      }
      const f = t * (palette.length - 1),
        j = Math.min(palette.length - 2, Math.floor(f))
      for (let m = 0; m < 3; m++)
        img.data[k + m] = light * (palette[j][m] + (palette[j + 1][m] - palette[j][m]) * (f - j))
      const rgb = tint?.((x + 0.5) / w, (y + 0.5) / h, value)
      if (rgb) for (let m = 0; m < 3; m++) img.data[k + m] = rgb[m] * (rgb[3] ?? light)
      img.data[k + 3] = 255
    }
  const tmp = document.createElement('canvas')
  tmp.width = w
  tmp.height = h
  tmp.getContext('2d').putImageData(img, 0, 0)
  c.drawImage(tmp, 0, 0, c.canvas.width, c.canvas.height)
}
