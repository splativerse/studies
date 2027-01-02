import assert from 'node:assert/strict'
import test from 'node:test'
import { check, example } from '../scripts/check-detail.js'
import { detailKey, finalize, fineHeight, mosaic, regionalKey } from '../scripts/terrain-detail.js'

for (const [edge, spacing, seed] of [
  [false, 3600, 704],
  [true, 5400, 9354],
]) {
  test('regional routing and fine replay over ' + (edge ? 'rotated cube edge' : 'coast'), () => {
    const result = check(example(edge), spacing, seed)
    assert(result.transfers > 0 && result.acrossCentre > 0)
    assert(result.rerouted > 0 && result.changedChannels > 0)
    assert(result.changedFans > 0 && result.deposited > 0)
    for (const page of result.local) {
      assert(page.wetSamples > 0 && page.protectedSamples > page.wetSamples)
      assert.equal(page.changed > 0, page.footprint < 90)
    }
  })
}

test('overlap uses both charts in a stable order and rejects the far side', () => {
  const site = example()
  const [a] = site.charts
  const b = { ...a, id: 'second', raw: new Float32Array(1024 ** 2).fill(300) }
  const height = (charts) => mosaic(charts, site.radiusM)(site.axes[2])
  assert.equal(height([a, b]), (height([a]) + 300) / 2)
  assert.equal(height([b, a]), height([a, b]))
  assert.throws(() => mosaic([a], site.radiusM)(site.axes[2].map((v) => -v)), /coverage/)
})

test('the regional mixer applies a single shelf from immutable signed ground', () => {
  const n = 257
  const source = example().charts[0].raw
  const edited = Float32Array.from(
    { length: n ** 2 },
    (_, i) => source[(384 + Math.floor(i / n)) * 1024 + 384 + (i % n)],
  )
  const original = edited.slice()
  const fields = finalize(edited, n, 704)
  assert.deepEqual(edited, original)
  assert.deepEqual(finalize(edited, n, 704), fields)
  assert(fields.height.some((h, i) => h !== original[i]))
  for (let i = 0; i < edited.length; i++) {
    const h = original[i]
    assert.equal(fields.height[i], Math.fround(h + 0.2 * fields.weight[i] * 30 * Math.tanh(-h / 30)))
    assert.equal(fields.wet[i], Number(fields.height[i] <= 0))
  }
})

test('quiet deposits, channels, fans, flats, shores and coarse samples remain exact', () => {
  const fine = (h, grade = 0.2, weight = 0, quiet = false, channel = false, footprint = 12) =>
    fineHeight(h, grade, weight, quiet || channel, 400, 500, 600, 704, footprint)
  for (const args of [
    [-5],
    [0],
    [2],
    [50, 0.005],
    [50, 0.2, 0.5],
    [50, 0.2, 0, true],
    [50, 0.2, 0, false, true],
    [50, 0.2, 0, false, false, 90],
  ])
    assert.equal(fine(...args), args[0])
  assert.notEqual(fine(50), 50)
})

test('base, edit, local seed, footprint and page address separate derived revisions', () => {
  const key = (h, spacing) => regionalKey(Float32Array.of(h), { spacing })
  const rev = key(0, 3600)
  assert.notEqual(rev, key(1, 3600))
  assert.notEqual(rev, key(0, 5400))
  const pages = [
    [rev, 1, 10, 0],
    [rev, 1, 10, 1],
    [rev, 2, 10, 0],
    [rev, 1, 45, 0],
    [key(1, 3600), 1, 10, 0],
  ]
  assert.equal(new Set(pages.map((p) => detailKey(...p))).size, pages.length)
})
