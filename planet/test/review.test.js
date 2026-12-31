import test from 'node:test'
import assert from 'node:assert/strict'
import { preset } from '../src/model.js'
import { direction, locate, pages } from '../src/cube.js'
import { tileSource } from '../src/tiles.js'
import { sites, windowFor, review } from '../src/review.js'

test('global picks return fractional level-zero addresses on each cube face', () => {
  for (let face = 0; face < 6; face++) {
    const site = locate(direction(face, 10400.31, 53150.87, pages))
    assert.equal(site.face, face)
    assert.ok(Math.abs(site.x - 10400.31) < 1e-9)
    assert.ok(Math.abs(site.z - 53150.87) < 1e-9)
  }
})

test('mosaic preserves heights and orientation across a quarter turn, at a corner and at the shore', () => {
  const source = tileSource(preset('Snow line'))
  for (const site of [sites.seam, { face: 3, x: pages, z: 0, level: 13 }, sites.shore]) {
    const view = windowFor(site, site.level)
    const region = review(source, view)
    assert.equal(region.edgeError, 0)
    assert.equal(region.parentError, 0)
    assert.ok(region.maxDelta > 0)
    for (const { w, h, data } of [region.fine, region.parent]) {
      for (const x of [0, 37, w / 2, w / 2 + 1, w])
        for (const y of [0, 29, h]) {
          assert.equal(data[y * (w + 1) + x], source.ground(view.position(x / w, y / h)))
        }
    }
    if (site === sites.shore) {
      assert.ok(region.low < 0 && region.high > 0)
      assert.ok(region.widthM > 1200 && region.widthM < 1250)
    }
  }
})
