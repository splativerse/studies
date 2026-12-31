// Pack an existing prediction for the offline lab. Keep the entire footprint
// so drainage sees the same perimeter at every zoom level.
import { readFileSync, writeFileSync } from 'node:fs'
const [guide, input, out] = process.argv.slice(2)
const { values, ...config } = JSON.parse(readFileSync(guide))
const bytes = readFileSync(input)
if (bytes.length !== 1024 * 1024 * 4) throw Error('Expected 1024² float32 metres')
const grid = Buffer.alloc(bytes.length / 2)
for (let i = 0; i < grid.length / 2; i++) {
  const h = bytes.readFloatLE(i * 4)
  if (!Number.isFinite(h)) throw Error('Invalid elevation')
  grid.writeInt16LE(Math.round(h * 20), i * 2)
}
writeFileSync(out, JSON.stringify({ config, heights: grid.toString('base64') }) + '\n')
