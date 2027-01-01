// Standalone CPU reference. Input is a complete 512² row-major float32
// little-endian chart in metres, 90 m spacing, x east and y south.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const version = 'ground-geometry-v1'
export function measure(bytes) {
  const unknown = { version, status: 'unknown', reason: 'Expected 512² finite float32 LE heights at 90 m' }
  if (bytes.byteLength !== 512 * 512 * 4) return unknown
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const n = 128
  const grid = new Float64Array(n * n)
  for (let y = 0; y < 512; y++)
    for (let x = 0; x < 512; x++) {
      const h = data.getFloat32(4 * (y * 512 + x), true)
      if (!Number.isFinite(h)) return unknown
      grid[(y >> 2) * n + (x >> 2)] += h / 16
    }
  let steep = 0
  for (let i = 0; i < grid.length; i++) {
    const left = i % n ? i - 1 : i,
      right = i % n < n - 1 ? i + 1 : i
    const up = i >= n ? i - n : i,
      down = i + n < grid.length ? i + n : i
    const dx = (grid[right] - grid[left]) / ((right - left) * 360)
    const dy = (grid[down] - grid[up]) / (((down - up) / n) * 360)
    if (Math.hypot(dx, dy) > Math.tan((12 * Math.PI) / 180)) steep++
  }
  grid.sort()
  function quantile(p) {
    const t = (grid.length - 1) * p,
      i = Math.floor(t)
    return grid[i] + (t - i) * (grid[i + 1] - grid[i])
  }
  return {
    version,
    status: 'measured',
    sourceSha256: createHash('sha256').update(bytes).digest('hex'),
    spacingM: 360,
    widthM: 46080,
    reliefM: quantile(0.95) - quantile(0.05),
    steepFraction: steep / grid.length,
    thresholdDeg: 12,
    origin: 'unknown',
    uncertainty: 'Input accuracy and sub-grid relief unknown',
    scratchGridBytes: grid.byteLength,
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length < 3) throw Error('Pass one or more 90 m .f32 files')
  for (const file of process.argv.slice(2)) console.log(JSON.stringify(measure(readFileSync(file))))
}
