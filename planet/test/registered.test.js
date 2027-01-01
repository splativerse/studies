import assert from 'node:assert/strict'
import test from 'node:test'
import { registeredRegion } from '../scripts/diffusion/registered.js'
import { drainage, fans } from '../scripts/diffusion/drainage.js'

const n = 257
// The window around the middle chart lacks both the headwaters and the sea.
function slice(start, end, rotated) {
  const rows = end - start + 1
  const frame = rotated
    ? { east: n - 1, south: start, width: rows, height: n, turn: 1 }
    : { east: 0, south: start, width: n, height: rows, turn: 0 }
  const groundM = Float32Array.from({ length: n * rows }, (_, i) => {
    const x = rotated ? n - 1 - Math.floor(i / rows) : i % n
    const y = start + (rotated ? i % rows : Math.floor(i / n))
    return (191 - y) * 0.45 + Math.abs(x - 128) * 0.32
  })
  return { ...frame, groundM, referenceM: new Float32Array(groundM.length) }
}
const charts = [slice(0, 87, false), slice(82, 173, true), slice(167, 256, false)]
const full = slice(0, 256, false)
for (const kind of ['interrupted fold', 'valley', 'deposit']) {
  test(kind + ' uses cross-chart drainage, one protected shelf and unchanged source', () => {
    const original = structuredClone(charts)
    const displacement = (x, y, shift = 0) => {
      const u = (x - 128 - shift) / 24,
        v = (y - 143) / 36
      const taper = Math.max(0, 1 - u * u - v * v) ** 2
      return (
        taper *
        (kind === 'interrupted fold' ? 45 * Math.cos(u * Math.PI * 1.2) : kind === 'valley' ? -35 : 24)
      )
    }
    const before = registeredRegion(n, charts, 704)
    const edited = registeredRegion(n, charts, 704, displacement)
    const shifted = registeredRegion(n, charts, 704, (x, y) => displacement(x, y, 44))
    assert.deepEqual(registeredRegion(n, [...charts].reverse(), 704, displacement), edited)
    assert.deepEqual(charts, original)
    assert.notDeepEqual(edited.receiver, before.receiver)
    assert.notDeepEqual(edited.receiver, shifted.receiver)
    const raw = full.groundM.map((h, i) => h + displacement(i % n, Math.floor(i / n)))
    const flow = drainage(raw, n)
    const { weight, streams } = fans(raw, n, flow, 704)
    for (const key of ['areaM2', 'receiver', 'spillM', 'mouths']) assert.deepEqual(edited[key], flow[key])
    assert.deepEqual(edited.weight, weight)
    assert.deepEqual(edited.streams, streams)
    assert.ok(weight.some((v) => v > 0))
    assert.ok(edited.unresolved.some(Boolean))
    assert.ok(edited.mouths.some((m) => m.km2 > 50))
    assert.ok(edited.areaM2[n * 100 + 128] > 10e6)
    for (let i = 0; i < raw.length; i++) {
      const h = Math.fround(raw[i] + 0.2 * weight[i] * 30 * Math.tanh(-raw[i] / 30))
      assert.equal(edited.heightM[i], h)
      assert.equal(edited.wet[i], Number(h <= 0))
    }
  })
}
