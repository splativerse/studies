import assert from 'node:assert/strict'
import test from 'node:test'
import { visit } from '../src/registered-grid.js'
import { registeredRegion } from '../scripts/diffusion/registered.js'
import { surveyBoundary } from '../scripts/diffusion/ownership.js'
import { drainage, fans } from '../scripts/diffusion/drainage.js'

const n = 257
const cores = [
  { id: 0, east: 0, south: 0, width: n, height: 64 },
  { id: 1, east: 0, south: 64, width: 64, height: 129 },
  { id: 2, east: 64, south: 64, width: 65, height: 129 },
  { id: 3, east: 129, south: 64, width: 64, height: 129 },
  { id: 4, east: 193, south: 64, width: 64, height: 129 },
  { id: 5, east: 0, south: 193, width: n, height: 64 },
]
const inner = [2, 3]
const centre = 128 * n + 128
const inside = (i) => i % n >= 64 && i % n <= 192 && i >= 64 * n && i < 193 * n
function charts(raw) {
  return cores.map(({ id, east, south, width, height }) => {
    const frame = id % 2
      ? { east: east + width - 1, south, width: height, height: width, turn: 1 }
      : { east, south, width, height, turn: 0 }
    const groundM = new Float32Array(width * height)
    visit(n, frame, (i, j) => { groundM[j] = raw[i] })
    return { ...frame, groundM, referenceM: new Float32Array(groundM.length) }
  })
}

// Independent area replay with only local receivers, local land and imports.
function accumulate(raw, receiver, incoming) {
  const area = new Float64Array(n * n)
  const pending = new Uint8Array(n * n)
  for (let i = 0; i < raw.length; i++) {
    if (!inside(i)) continue
    if (raw[i] > 0) area[i] = 8100
    if (inside(receiver[i])) pending[receiver[i]]++
  }
  for (const link of incoming) {
    assert.ok(!inside(link.i) && inside(link.next))
    area[link.next] += link.areaM2
  }
  const ready = []
  for (let i = 0; i < raw.length; i++) if (inside(i) && !pending[i]) ready.push(i)
  for (const i of ready) {
    const next = receiver[i]
    if (!inside(next)) continue
    area[next] += area[i]
    if (!--pending[next]) ready.push(next)
  }
  assert.equal(ready.length, 129 ** 2)
  return area
}

for (const [seed, sea] of [[704, 214], [9354, 280]]) {
  test('Outside diversion changes imports on immutable ground, seed ' + seed, () => {
    const raw = Float32Array.from({ length: n * n }, (_, i) =>
      (sea - Math.floor(i / n)) * 0.45 + Math.abs(i % n - 128) * 0.32)
    const inputs = charts(raw)
    const original = registeredRegion(n, inputs, seed)
    // Divert the upper valley to an unresolved land exit outside the survey.
    const edit = (x, y) => y === 28 && x <= 128 ? 1 + x / 20 - raw[y * n + x] : 0
    const region = registeredRegion(n, inputs, seed, edit)
    const edges = surveyBoundary(n, region, cores, inner)
    const reversed = registeredRegion(n, [...inputs].reverse(), seed, edit)
    assert.deepEqual(surveyBoundary(n, reversed, [...cores].reverse(), [3, 2]), edges)
    assert.deepEqual(reversed, region)
    assert.deepEqual(inputs, charts(raw))
    assert.throws(() => registeredRegion(n, inputs.slice(1), seed, edit), /Incomplete/)
    assert.throws(() => surveyBoundary(n, region, cores, [7]), /Unknown/)
    const edited = raw.map((h, i) => h + edit(i % n, Math.floor(i / n)))
    const reference = drainage(edited, n)
    const { weight, streams } = fans(edited, n, reference, seed)
    assert.deepEqual(region.receiver, reference.receiver)
    assert.deepEqual(region.weight, weight)
    assert.deepEqual(region.streams, streams)
    if (sea < n) assert.notDeepEqual(region.weight, original.weight)
    const area = accumulate(edited, reference.receiver, edges.incoming)
    assert.ok(area[centre] < original.areaM2[centre])
    assert.ok(area[centre] > accumulate(edited, reference.receiver, [])[centre])
    for (let i = 0; i < raw.length; i++) {
      if (inside(i)) {
        assert.equal(region.raw[i], raw[i])
        assert.equal(area[i], reference.areaM2[i])
      }
      const h = Math.fround(edited[i] - 6 * weight[i] * Math.tanh(edited[i] / 30))
      assert.equal(region.heightM[i], h)
      assert.equal(region.wet[i], Number(h <= 0))
    }
    assert.ok(edges.outgoing.some((t) => t.i === 192 * n + 128 && t.endOwner === 5))
    for (const link of edges.outgoing) {
      assert.ok(inside(link.i) && !inside(link.next))
      assert.equal(link.areaM2, area[link.i])
      let end = link.next
      while (reference.receiver[end] >= 0) end = reference.receiver[end]
      assert.equal(link.end, end)
      assert.equal(link.unresolved, reference.spillM[end] > 0)
    }
    assert.equal(edges.outgoing.every((link) => link.unresolved), sea >= n)
  })
}
