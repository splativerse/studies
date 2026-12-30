import test from 'node:test'
import assert from 'node:assert/strict'
import { initial, settings, sites, survey, geology } from '../src/model.js'
import { collection } from '../src/surfaces.js'
import { groundPlan, cover } from '../src/ground.js'
import { groundMask } from '../../materials/ground.js'
import { patchSamples } from '../../materials/tiling.js'
import { grow } from '../../plantae/src/grow.js'
import { meshPlant, dispose } from '../../plantae/src/mesh.js'

test('reference substrates include clear ice, scree, arid pavement and wet alluvium', () => {
  const site = (from, extra = {}) => survey({ ...initial, from, position: 0, spread: 0, ...extra })
  for (const code in sites) {
    const s = site(code)
    const geo = cover(s)
    assert.ok(geo.share >= 0 && geo.share <= 1 - s.bare)
    assert.deepEqual(s, survey(s.settings))
  }
  assert.equal(cover(site('BWh')).name, 'Desert pavement')
  assert.equal(cover(site('ET')).name, 'Frost scree')
  assert.equal(cover(site('Cfb', { habitat: 'Wet meadow' })).name, 'River gravel')
  assert.equal(cover(site('EF', { geology: 'Black sand' })).count, 0)
  assert.equal(site('EF', { habitat: 'Palm grove' }).plants.length, 0)
  assert.throws(() => settings({ ...initial, stones: -1 }))
  assert.throws(() => settings({ ...initial, geology: 'unknown' }))
})

test('the roots and stones agree with the dominant PBR sample at their world positions', () => {
  for (const layer of geology) {
    const s = survey({ ...initial, from: 'BSk', habitat: 'Grassland', geology: layer })
    const [bed] = collection(s)
    const { roots, rocks } = bed.layout
    assert.deepEqual(bed.layout, groundPlan(s, bed, s.settings.seed))
    const mask = groundMask(bed, s.settings.seed)
    const patch = ({ x, z }) => {
      const winner = patchSamples(x, z, bed.tileMeters, s.settings.seed).sort(
        (a, b) => b.weight - a.weight,
      )[0]
      return mask.at(winner.u, winner.v)
    }
    assert.ok(roots.length)
    for (const root of roots) {
      const component = patch(root)
      assert.ok(!component.ice)
      assert.equal(component.label, root.patch)
      if (root.id !== 'mat') assert.ok(!['stone', 'gravel'].includes(component.kind))
      assert.equal(s.plots[root.plot].plant.id, root.id)
    }
    for (const rock of rocks) assert.ok(patch(rock).mineral)
    const placements = [...rocks, ...roots]
    for (const [i, a] of placements.entries())
      for (const b of placements.slice(0, i)) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > a.r + b.r)
    assert.equal(rocks.length === 0, layer === 'Soil only')
  }
})
test('black sand palms have pinnate crowns on a sandy coastal site above an open shore', () => {
  const s = survey({
    ...initial,
    from: 'Af',
    to: 'Am',
    position: 15,
    spread: 18,
    geology: 'Black sand',
    habitat: 'Palm grove',
  })
  const [bed] = collection(s)
  assert.equal(s.environment.soil, 'Sand')
  assert.ok(bed.mix.some((c) => c.recipe.label === 'Black basalt sand'))
  assert.ok(bed.layout.roots.every((r) => r.z < bed.layout.side * 0.2))
  assert.ok(bed.layout.roots.some((r) => r.id === 'palm'))
  const palm = s.plants.find((p) => p.id === 'palm')
  const plant = grow(palm.seed, palm.parameters)
  assert.equal(plant.axes.length, 1)
  assert.ok(plant.leaves.every((l) => l.fan.pinnate))
  const mesh = meshPlant(plant)
  const live = mesh.userData.fronds.filter((f) => !f.dry)
  assert.ok(live.length > 15 && live.some((f) => f.length > 3 && f.span > 1))
  assert.ok(live.every((f) => f.length < 6))
  dispose(mesh)
  assert.deepEqual(bed, collection(survey(JSON.parse(JSON.stringify(s.settings))))[0])
  assert.equal(collection(survey({ ...s.settings, stones: 0 }))[0].layout.rocks.length, 0)
})
