import test from 'node:test'
import assert from 'node:assert/strict'
import { registeredRegion } from '../scripts/diffusion/registered.js'
import { ownership } from '../scripts/diffusion/ownership.js'

const n = 129
const cores = [0, 1, 2].map((id) => ({ id, east: 0, south: id * 43, width: n, height: 43 }))
function survey(ocean) {
  const groundM = Float32Array.from({ length: n * n }, (_, i) =>
    (ocean ? 112 : 140) - Math.floor(i / n) + 2 * Math.abs(i % n - 64),
  )
  return registeredRegion(n, [
    { east: 0, south: 0, width: n, height: n, turn: 0, groundM, referenceM: new Float32Array(n * n) },
  ], 704)
}

for (const ocean of [true, false]) {
  test('Upstream transfers across two owners to ' + (ocean ? 'open water' : 'unknown land'), () => {
    const flow = survey(ocean)
    const links = ownership(n, flow, cores)
    assert.deepEqual(ownership(n, flow, [...cores].reverse()), links)
    const { totals, transfers } = links
    for (const id of [0, 1]) {
      const link = transfers.find((t) => t.i === (id * 43 + 42) * n + 64)
      assert.equal(link.from, id)
      assert.equal(link.to, id + 1)
      assert.equal(link.next, link.i + n)
      assert.equal(link.areaM2, flow.areaM2[link.i])
      assert.ok(link.areaM2 > 43 * 8100)
    }
    assert.equal(totals[1].incomingM2, totals[0].outgoingM2)
    assert.equal(totals[1].outgoingM2, totals[2].incomingM2)
    assert.equal(totals[2].oceanM2 > 0, ocean)
    if (!ocean) assert.equal(totals.reduce((s, b) => s + b.unresolvedM2, 0), n * n * 8100)
  })
}

test('Require complete, disjoint, balanced owner cores', () => {
  const flow = survey(true)
  assert.throws(() => ownership(n, flow, cores.slice(1)), /Missing/)
  assert.throws(() => ownership(n, flow, [...cores, { ...cores[1], id: 4 }]), /Overlapping/)
  assert.throws(() => ownership(n, flow, [...cores, cores[1]]), /Invalid/)
  flow.areaM2[42 * n + 64]++
  assert.throws(() => ownership(n, flow, cores), /imbalance/)
})
