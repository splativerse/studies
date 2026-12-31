import { compatible } from '../src/space.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { initial, settings, sites, survey, geology } from '../src/model.js'
import { collection } from '../src/surfaces.js'
import { groundPlan, cover } from '../src/ground.js'
import { groundMask } from '../../materials/ground.js'
import { patchSamples } from '../../materials/tiling.js'
import { validate } from '../../plantae/src/model.js'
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
  assert.deepEqual(
    site('EF', { habitat: 'Palm grove' }).plants.map((p) => p.id),
    ['mat'],
  )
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

test('nunatak colonies need exposed rock and keep the local EF climate', () => {
  const config = { ...initial, from: 'EF', to: 'ET', position: 0, spread: 0 }
  const sheet = survey({ ...config, stones: 0 })
  assert.equal(sheet.bare, 1)
  assert.equal(sheet.plants.length, 0)
  assert.deepEqual(sheet.soils, { Ice: 1 })
  assert.equal(survey({ ...config, geology: 'Soil only' }).bare, 1)
  for (const seed of [0, 1729, 4294967295]) {
    const s = survey({ ...config, seed })
    const more = survey({ ...s.settings, stones: 100 })
    assert.deepEqual(s.weights, sheet.weights)
    assert.deepEqual(s.environment, sheet.environment)
    assert.equal(s.soils.Ice, s.bare)
    assert.equal(s.soils.Rock, s.habitats.Nunatak)
    assert.ok(s.bare > more.bare && more.bare >= 0.8)
    assert.deepEqual(
      s.plants.map((p) => p.id),
      ['mat'],
    )
    assert.equal(s.plants[0].weight + s.bare, 1)
    for (const [i, { environment: e, plant }] of s.plots.entries()) {
      assert.equal(e.code, 'EF')
      assert.equal(e.soilWaterFraction, null)
      if (!plant) {
        assert.equal(e.soil, 'Ice')
        continue
      }
      assert.equal(e.soil, 'Rock')
      assert.equal(e.habitat, 'Nunatak')
      assert.equal(plant.parameters.extension, 'Rock outcrop')
      assert.equal(plant.id, 'mat')
      assert.deepEqual(plant, more.plots[i].plant)
      validate(plant.seed, plant.parameters)
    }
    const [bed] = collection(s)
    assert.deepEqual(bed, collection(survey(JSON.parse(JSON.stringify(s.settings))))[0])
    assert.equal(bed.count, 0)
    assert.equal(bed.mix.length, 2)
    assert.equal(bed.mix.find((c) => c.recipe.ice).weight, s.bare)
    const mask = groundMask(bed, seed)
    assert.ok(bed.layout.roots.length)
    for (const root of bed.layout.roots) {
      assert.equal(root.attachment, 'Rock outcrop')
      assert.ok(mask.worldAt(root.x, root.z).outcrop)
      assert.ok(root.y < 0)
    }
    const frozen = { ...bed, mix: bed.mix.filter((c) => c.recipe.ice) }
    assert.equal(groundPlan(s, frozen, seed).roots.length, 0)
  }
})

test('an ice margin reserves granite and bare ice separately from rooted tundra', () => {
  const s = survey({ ...initial, from: 'ET', to: 'EF', position: 54, spread: 95 })
  const [bed] = collection(s)
  const sum = (f) => bed.mix.reduce((v, c) => v + (f(c.recipe) ? c.weight : 0), 0)
  assert.ok(s.bare > 0 && s.habitats.Nunatak > 0 && s.soils.Rock > s.habitats.Nunatak)
  assert.ok(Math.abs(sum((r) => r.ice) - s.bare) < 1e-8)
  assert.ok(Math.abs(sum((r) => r.outcrop) - s.habitats.Nunatak) < 1e-8)
  assert.ok(Math.abs(sum((r) => r.mineral) - cover(s).share) < 1e-8)
  for (const { environment, plant } of s.plots)
    if (environment.code === 'EF' && plant) assert.equal(plant.id, 'mat')
})

test('prairie density fills only available ground and preserves the original survey', () => {
  for (const position of [0, 27, 70]) {
    const settings = { ...initial, from: 'BSk', to: 'Cfb', position, habitat: 'Grassland' }
    const result = survey(settings)
    const [bed] = collection(result)
    const { grass, rocks, roots, side, seed } = bed.layout
    assert.equal(bed.geology.name, 'Prairie gravel')
    assert.ok(grass.length > 50 && grass.length <= 784)
    const { worldAt } = groundMask(bed, seed)
    for (const { source, x, z } of grass) {
      assert.ok(Math.max(Math.abs(x), Math.abs(z)) < side / 2)
      const patch = worldAt(x, z)
      assert.ok(!patch.ice && !['stone', 'gravel'].includes(patch.kind))
      assert.ok(rocks.every((r) => Math.hypot(x - r.x, z - r.z) > r.r))
      const plant = result.plots[roots[source].plot].plant
      assert.equal(plant.parameters.forks, 0)
    }
    const sparse = survey({ ...settings, grassDensity: 0 })
    const empty = collection(sparse)[0].layout
    assert.deepEqual(sparse.plots, result.plots)
    assert.deepEqual(roots, empty.roots)
    assert.deepEqual(rocks, empty.rocks)
    assert.deepEqual(empty.grass, [])
    assert.deepEqual(groundPlan(result, bed, seed), bed.layout)
  }
  assert.throws(() => survey({ ...initial, grassDensity: 151 }))
  assert.equal(collection(survey(initial))[0].layout.grass, undefined)
})

test('prairie grasses, seed heads and wildflower colonies share a reproducible plot', () => {
  const input = {
    ...initial,
    from: 'BSk',
    to: 'Cfb',
    position: 27,
    habitat: 'Grassland',
    seed: 414,
    grassDensity: 130,
    flowerDensity: 140,
  }
  const result = survey(input)
  const [bed] = collection(result)
  const { roots, grass, recruits, rocks, seed } = bed.layout
  assert.deepEqual(
    new Set(roots.filter((p) => p.grass).map((p) => p.id)),
    new Set(['little', 'wheat', 'grama', 'buffalo']),
  )
  assert.ok(roots.some((p) => result.plots[p.plot].plant.parameters.reproduction === 'Seed heads'))
  assert.ok(recruits.length)
  const { worldAt } = groundMask(bed, seed)
  const occupied = [...rocks, ...roots, ...grass.map((p) => ({ ...roots[p.source], ...p }))]
  for (const p of recruits) {
    const parent = roots[p.source]
    assert.equal(result.plots[parent.plot].plant.parameters.reproduction, 'Flowers')
    const spot = { ...parent, ...p }
    assert.ok(occupied.every((other) => compatible(other, spot)))
    assert.ok(!['stone', 'gravel'].includes(worldAt(p.x, p.z).kind))
    occupied.push(spot)
  }
  for (const flowerDensity of [0, 50]) {
    const [sparse] = collection(survey({ ...input, flowerDensity }))
    assert.deepEqual(sparse.layout.roots, roots)
    assert.deepEqual(sparse.layout.grass, grass)
    assert.deepEqual(sparse.layout.recruits, recruits.slice(0, sparse.layout.recruits.length))
    if (!flowerDensity) assert.equal(sparse.layout.recruits.length, 0)
  }
  assert.throws(() => survey({ ...input, flowerDensity: 151 }), /wildflower/)
})
