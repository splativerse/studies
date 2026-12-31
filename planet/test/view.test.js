import test from 'node:test'
import assert from 'node:assert/strict'
import { preset } from '../src/model.js'
import { view, rotate, project } from '../src/view.js'

test('linked views turn together from either globe', () => {
  const p = preset('Mixed coast')
  for (const side of ['left', 'right']) {
    const next = rotate(p, side, view(p, side), 0.25, -0.5)
    assert.deepEqual(view(next, 'left'), { longitude: -45, latitude: -90 })
    assert.deepEqual(view(next, 'right'), view(next, 'left'))
    assert.deepEqual(project([0, -1, 0], view(next, side)), [0.5, 0.5])
  }
})

test('independent views can cross the poles without changing the selected parcel or time', () => {
  const p = { ...preset('Mixed coast'), linked: false }
  const next = rotate(p, 'right', view(p, 'right'), 0, 0.75)
  const camera = view(next, 'right')
  assert.equal(camera.latitude, 135)
  assert.deepEqual(view(next, 'left'), view(p, 'left'))
  assert.equal(project([1, 0, 0], camera), undefined)
  assert.deepEqual(project([1, 0, 0], view(next, 'left')), [0.5, 0.5])
  const turned = rotate(next, 'left', view(next, 'left'), 0, -1.25)
  assert.deepEqual(view(turned, 'right'), camera)
  assert.equal(turned.latitude, 135)
  assert.equal(turned.tick, p.tick)
  assert.equal(turned.site, p.site)
})

test('horizontal drag moves the surface in the drag direction when upside down', () => {
  const p = { ...preset('Mixed coast'), latitude: 180 }
  const next = rotate(p, 'left', view(p, 'left'), 0.25, 0)
  assert.ok(project([-1, 0, 0], view(next, 'left'))[0] > 0.5)
})

import { terrainPoint } from '../src/view.js'
test('a zoomed orbital selection gives the same tile direction even across the poles', () => {
  for (const zoom of [1, 4, 64])
    for (const latitude of [-175, -90, 0, 70, 120]) {
      const camera = { latitude, longitude: 179, zoom }
      const [x, y, z] = terrainPoint(0.21, 0.68, camera)
      const [u, v] = project([z, y, x], camera)
      assert.ok(Math.abs(Math.hypot(x, y, z) - 1) < 1e-12)
      assert.ok(Math.abs(u - 0.21) + Math.abs(v - 0.68) < 1e-12)
    }
})
