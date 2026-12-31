// Inspect the same surface at four apparent sizes with 4x4 samples per pixel.
// Each row uses the exact same sample population and the same illumination.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
const here = fileURLToPath(new URL('.', import.meta.url))
const dir = join(here, 'build/lod')
const results = [],
  tiles = []
const side = 256,
  aa = 4,
  w = side * aa
for (const zoom of [1, 0.5, 0.25, 0.125]) {
  const path = join(dir, String(zoom))
  execFileSync(
    process.execPath,
    [
      join(here, 'compare.mjs'),
      'lithos',
      '--preset',
      'Desert strata',
      '--seed',
      '42',
      ...process.argv.slice(2),
      '--out',
      path,
      '--set',
      'zoom=' + zoom,
      '--size',
      w,
    ],
    { stdio: ['ignore', 'ignore', 'inherit'] },
  )
  const { parameters, stats } = JSON.parse(readFileSync(join(path, 'target.json')))
  function downsample(name) {
    const bytes = readFileSync(join(path, name + '.bin'))
    const src = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4)
    const out = new Float32Array(side * side * 4)
    for (let i = 0; i < w * w; i++) {
      const k = 4 * (Math.floor((i % w) / aa) + side * Math.floor(i / (w * aa)))
      for (let c = 0; c < 3; c++) out[k + c] += src[3 * i + c] / (aa * aa)
      out[k + 3] += (name === 'mesh' ? Number(src[3 * i] > 0) : src[3 * w * w + i]) / (aa * aa)
    }
    return out
  }
  const a = downsample('mesh'),
    b = downsample('vulkan'),
    diff = new Float32Array(a.length)
  let area = 0,
    loss = 0,
    extra = 0,
    objectPixels = 0,
    sum = 0,
    left = side,
    right = -1,
    base = 0,
    light = 0
  for (let i = 0; i < a.length; i += 4) {
    const m = a[i + 3],
      g = b[i + 3]
    if (!m && !g) continue
    if (m) {
      left = Math.min(left, (i / 4) % side)
      right = Math.max(right, (i / 4) % side)
    }
    objectPixels++
    area += m
    loss += Math.max(0, m - g)
    extra += Math.max(0, g - m)
    for (let c = 0; c < 3; c++) {
      const d = Math.abs(a[i + c] - b[i + c])
      diff[i + c] = 4 * d
      sum += d * d
      const l = [0.2126, 0.7152, 0.0722][c]
      base += a[i + c] * l
      light += b[i + c] * l
    }
  }
  if (!area) throw Error('No visible specimen')
  results.push({
    pixels: right - left + 1,
    zoom,
    triangles: stats.triangles,
    splats: parameters.count,
    lostPct: (100 * loss) / area,
    extraPct: (100 * extra) / area,
    objectRMSE: Math.sqrt(sum / (objectPixels * 3)),
    lumaChangePct: 100 * (light / base - 1),
  })
  for (const [label, data] of [
    ['Triangles', a],
    ['Vulkan splats', b],
    ['Error x4', diff],
  ]) {
    const file = join(path, label + '.png')
    const rgb = Uint8ClampedArray.from(
      data.filter((_, i) => i % 4 !== 3),
      (v) => v * 255,
    )
    execFileSync('magick', ['-size', side + 'x' + side, '-depth', '8', 'rgb:-', file], { input: rgb })
    tiles.push('-label', label + '  /  ' + (right - left + 1) + ' px', file)
  }
}
execFileSync('magick', [
  'montage',
  '-background',
  '#fafaf7',
  '-fill',
  '#22382f',
  '-font',
  'DejaVu-Sans',
  '-pointsize',
  '15',
  ...tiles,
  '-tile',
  '3x',
  '-geometry',
  '+4+8',
  join(dir, 'handoff.png'),
])
writeFileSync(join(dir, 'report.json'), JSON.stringify(results, null, 2) + '\n')
console.table(results)
console.log(join(dir, 'handoff.png'))
