import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { direction } from '../../src/cube.js'
import { preset } from '../../src/model.js'
import { tileSource } from '../../src/tiles.js'
import { sites as originalSites, plateSites, windowFor, review } from '../../src/review.js'
import { cubePatch } from './cube-patch.js'

const p = preset('Snow line')
const config = JSON.parse(readFileSync(process.argv[2]))
if (config.geology) p.geology = config.geology
const sites = ['plates', 'volcanic'].includes(p.geology) ? plateSites : originalSites
const bytes = readFileSync(process.argv[3])
const id = 'coarse-v1/' + createHash('sha256').update(bytes).digest('hex')
const patch = cubePatch(
  config,
  new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4),
  id,
  p.radiusKm * 1000,
)
const source = tileSource(p, patch)
const shared = new Map()
for (let face = 0; face < 6; face++) {
  const tile = source.tile(face, 0, 0, 16, null)
  for (let i = 0; i <= 64; i++)
    for (let j = 0; j <= 64; j++) {
      if (i > 0 && i < 64 && j > 0 && j < 64) continue
      const up = direction(face, i, j, 64),
        key = up.join(',')
      if (!shared.has(key)) shared.set(key, [])
      shared.get(key).push({ face, up, h: tile.heightM[j * 65 + i], raw: patch.guide(up, face).height })
    }
}
let corners = 0,
  edgeSamples = 0,
  maxJump = 0,
  maxSlopeGap = 0
const edges = new Set()
for (const group of shared.values()) {
  const { up, h } = group[0]
  for (const entry of group) assert.equal(entry.h, h)
  const raw = group.map((s) => s.raw)
  maxJump = Math.max(maxJump, Math.max(...raw) - Math.min(...raw))
  if (group.length === 3) {
    corners++
    continue
  }
  assert.equal(group.length, 2)
  edgeSamples++
  edges.add(group.map((s) => s.face).join('/'))
  // Cross the seam along a single great circle. Compare guide slopes in
  // the same physical direction, not unrelated local chart axes.
  const [a, b] = group.map((s) => direction(s.face, 1, 1, 2))
  const tangent = a.map((v, i) => (v - b[i]) / Math.SQRT2)
  const height = (m) => patch.guide(up.map((v, i) => v + (tangent[i] * m) / source.radiusM)).height
  const gap = Math.abs(height(1) - height(0) - (height(0) - height(-1)))
  maxSlopeGap = Math.max(maxSlopeGap, gap)
}
assert.equal(edges.size, 12)
assert.equal(corners, 8)
assert.equal(edgeSamples, 12 * 63)
assert.ok(maxSlopeGap < 0.0001)
const strip = review(source, windowFor(sites.seam, 10))
assert.equal(strip.edgeError, 0)
assert.equal(strip.parentError, 0)
console.log({
  edges: edges.size,
  corners,
  edgeSamples,
  maxJump,
  maxSlopeGap,
  stripEdges: strip.edgeError,
  inherited: strip.parentError,
})
