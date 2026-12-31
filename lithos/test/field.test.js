import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { defaults } from '../src/model.js'
import { restore } from '../src/atlas.js'
import { field } from '../src/field.js'
import { bands, bandLimits, fieldPreset, compositions } from '../src/fields.js'
import { bedSurfaces } from '../src/surfaces.js'
import { measure } from '../src/rock.js'
import { groundField, blendGround } from '../../materials/ground.js'
import { bake } from '../../materials/bake.js'

function describe(group) {
  return group.children.map((m) => [m.userData, m.position.toArray(), m.rotation.y])
}
test('each field replays counts, dimensions, ground and all member transforms', () => {
  for (const name of Object.keys(compositions)) {
    const settings = fieldPreset(name, defaults)
    const a = field(1729, settings.params, settings)
    const data = JSON.parse(JSON.stringify(a.userData))
    const { base, seed } = restore(data)
    assert.deepEqual(describe(field(seed, base, data)), describe(a), name)
    for (const band of bands) {
      const members = a.children.filter((c) => c.userData.band === band.label)
      assert.equal(members.length, settings[band.key])
      const [min, max] = bandLimits(base.size, band, settings.sorting)
      for (const rock of members) {
        const b = rock.geometry.boundingBox
        assert.ok(Math.abs(b.min.y) < 1e-7)
        const mm = 1000 * Math.max(...b.getSize(new Vector3()).toArray())
        assert.ok(mm >= min - 1e-4 && mm <= max + 1e-4)
      }
    }
    assert.ok(measure(a.children[0].geometry).volume > 0)
    const [bed] = bedSurfaces(base, a)
    assert.deepEqual(bed.source, a.userData)
    assert.equal(
      bed.populations.reduce((n, p) => n + p.count, 0),
      a.children.length,
    )
  }
})
test('the coarse skeleton stays fixed under gap fill, even under giant blocks', () => {
  const p = fieldPreset('Andesite · block flow')
  p.params.size = 64000
  const a = field(0, p.params, { ...p, small: 0 })
  const b = field(0, p.params, { ...p, small: 360 })
  assert.deepEqual(describe(a), describe(b).slice(0, a.children.length))
  assert.ok(b.children.at(-1).userData.params.size < 600)
  assert.equal(bedSurfaces(p.params, b)[0].tileMeters, 3.2)
  assert.equal(bedSurfaces(p.params)[0].tileMeters, 1.25)
  for (const [k, v] of Object.entries({
    small: 361,
    medium: -1,
    large: 1.5,
    bed: 'unknown',
    composition: 'bogus',
    spacing: 101,
    deposit: false,
  }))
    assert.throws(() => restore({ ...b.userData, [k]: v }))
})
test('a crowded field has a separating axis between every pair of rotated meshes', () => {
  const p = fieldPreset('Pāhoehoe · rope folds')
  const group = field(4294967295, p.params, { ...p, spacing: 0, large: 18, medium: 24, small: 40 })
  group.updateMatrixWorld()
  const axes = Array.from(
    { length: 8 },
    (_, i) => new Vector3(Math.cos((i * Math.PI) / 8), 0, Math.sin((i * Math.PI) / 8)),
  )
  const point = new Vector3()
  const ranges = group.children.map((m) => {
    const positions = m.geometry.attributes.position
    const range = axes.map(() => [Infinity, -Infinity])
    for (let j = 0; j < positions.count; j++) {
      point.fromBufferAttribute(positions, j).applyMatrix4(m.matrixWorld)
      for (let k = 0; k < axes.length; k++) {
        const proj = point.dot(axes[k])
        range[k][0] = Math.min(range[k][0], proj)
        range[k][1] = Math.max(range[k][1], proj)
      }
    }
    return range
  })
  for (const [i, a] of ranges.entries())
    for (let j = 0; j < i; j++) {
      const b = ranges[j]
      assert.ok(
        a.some(([lo, hi], k) => hi < b[k][0] || lo > b[k][1]),
        i + ' overlaps ' + j,
      )
    }
})
test('volcanic ground fields wrap and produce distinct replayable five-map sets', () => {
  const patterns = new Set()
  for (const name of [
    'Basalt over tephra',
    'Pāhoehoe · rope folds',
    'ʻAʻā · clinker',
    'Andesite · block flow',
  ]) {
    const p = fieldPreset(name)
    const a = field(42, p.params, { ...p, large: 0, medium: 0, small: 0 })
    const [bed] = bedSurfaces(p.params, a)
    const sample = groundField(bed, 42)
    const read = (x, y) => {
      const f = new Float32Array(5)
      sample(x, y, f, 0)
      return f
    }
    for (let j = 0; j < 64; j++) assert.deepEqual(read(j / 64, 0.25), read(j / 64 - 1, 1.25))
    const maps = bake(bed, 42, 64, { warp: 37, drift: 20 })
    assert.deepEqual(maps, bake(JSON.parse(JSON.stringify(bed)), 42, 64, { warp: 37, drift: 20 }))
    assert.equal(Object.keys(maps).length, 5)
    patterns.add(maps.height.slice(0, 50).join())
    const mix = blendGround(bedSurfaces(defaults)[0], { tiles: [{ recipe: bed }] })
    assert.ok(mix.mix.length > bed.mix.length)
  }
  assert.equal(patterns.size, 4)
})

test('sandstone fractures vary in aspect within each field, with different median thickness across fields', () => {
  const medians = []
  for (const kind of ['flakes', 'ledges', 'slabs']) {
    const options = fieldPreset('Sandstone ' + kind)
    const g = field(42, options.params, options)
    const [bed] = bedSurfaces(options.params, g)
    assert.equal(bed.tileMeters, 4.8)
    assert.ok(bed.mix.every((c) => c.recipe.plates === kind))
    const aspects = g.children
      .map((m) => {
        const d = m.geometry.boundingBox.getSize(new Vector3())
        return d.y / Math.max(d.x, d.z)
      })
      .sort((a, b) => a - b)
    assert.ok(aspects.at(-1) > 3 * aspects[0])
    medians.push(aspects[Math.floor(aspects.length / 2)])
  }
  assert.ok(medians[0] < medians[1] && medians[1] < medians[2])
})
