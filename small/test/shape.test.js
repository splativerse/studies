import test from 'node:test'
import assert from 'node:assert/strict'
import { examples } from '../src/model.js'
import { shape, impactHeight, varyShape } from '../src/shape.js'

const aggregate = examples['Loose aggregate']
const ridged = examples['Ridged oblong']

test('body mesh stays fixed through rotation, material and orbital changes', () => {
  const first = shape(1729, aggregate)
  const again = shape(1729, { ...aggregate, spin: 270, tilt: 90, km: 100, position: 0, ice: 1 })
  assert.deepEqual(first, again)
  const other = shape(44261, aggregate)
  assert.notDeepEqual(first.pits, other.pits)
  assert.notEqual(first.points.length, other.points.length)
})

test('metaballs form one connected mesh at two seeds and extreme elongation', () => {
  for (const [seed, p] of [
    [1729, aggregate],
    [44261, aggregate],
    [1729, { ...aggregate, waist: 0.75, elongation: 9, impacts: 220, basin: 0.75 }],
  ]) {
    const { points, faces } = shape(seed, p)
    assert.ok(points.length > 1000 && points.every((q) => q.every(Number.isFinite)))
    const parent = points.map((_, i) => i)
    function root(i) {
      while (parent[i] !== i) {
        parent[i] = parent[parent[i]]
        i = parent[i]
      }
      return i
    }
    for (let i = 0; i < faces.length; i += 3) {
      const a = faces[i],
        b = faces[i + 1],
        c = faces[i + 2]
      assert.ok(a !== b && a !== c && b !== c && Math.max(a, b, c) < points.length)
      parent[root(a)] = root(b)
      parent[root(b)] = root(c)
    }
    assert.ok(parent.every((_, i) => root(i) === root(0)))
  }
})

test('ridge remains independently adjustable and younger impacts cut older relief', () => {
  const smooth = { ...ridged, impacts: 0, rough: 0 }
  const plain = shape(1729, { ...smooth, ridge: 0 })
  const crest = shape(1729, smooth)
  const heights = crest.points.map((v, i) => Math.hypot(...v) - Math.hypot(...plain.points[i]))
  assert.ok(heights.some((h) => h > 0.1) && heights.some((h) => h < 0.001))
  const early = shape(1729, { ...ridged, impacts: 2 })
  const late = shape(1729, ridged)
  assert.deepEqual(late.pits.slice(0, 2), early.pits)
  assert.equal(late.pits.length, ridged.impacts)
  assert.ok(impactHeight(0, 1, 0.5, 0) > 0)
  assert.ok(impactHeight(0.2, 0, 0.5, 0) < 0)
  assert.ok(impactHeight(0, 0, 0.5, 0) < impactHeight(0, 0, 0.5, 1))
})

test('seeded variations respect the preset and leave non-shape parameters alone', () => {
  for (const base of Object.values(examples)) {
    if ('width' in base) continue
    const a = varyShape(1729, base)
    assert.notDeepEqual(a, varyShape(1730, base))
    assert.deepEqual(a, varyShape(1729, base))
    for (const key of ['km', 'spin', 'tilt', 'ice', 'carbon', 'metal', 'q', 'position', 'e'])
      assert.ok(!(key in a))
    for (let seed = 1; seed < 500; seed++) {
      const v = varyShape(seed, base)
      assert.ok(v.elongation >= 1 && v.elongation <= 9)
      assert.ok(Number.isInteger(v.impacts) && v.impacts >= 0 && v.impacts <= 220)
      assert.ok(v.waist <= 0.75 && v.basin >= 0.12 && v.basin <= 0.75)
      if (base === aggregate) assert.ok(v.rubble > 0.5)
      if (base === ridged) assert.ok(v.ridge > 0.5)
    }
  }
})
