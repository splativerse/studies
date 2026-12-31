import { surfaceFamilies, varySurface } from '../src/histories.js'
import { windowFor, impactSection } from '../src/review.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { preset } from '../src/model.js'
import { tileSource } from '../src/tiles.js'
import { geology } from '../src/geology.js'
import { locate, direction } from '../src/cube.js'

const p = preset('Lunar highlands')
const moon = tileSource(p)
test('plate provinces survive dry, basalt and flooded recipes without inventing liquid', () => {
  assert.deepEqual(p, JSON.parse(readFileSync(new URL('../examples/moon.json', import.meta.url))).params)
  assert.equal(moon.surfaceWater(), null)
  assert.equal(moon.drainage(), null)
  const bare = geology({ ...p, basaltPct: 0 })
  const flooded = geology({ ...p, medium: 'water', coverage: 50, right: 'coast' })
  const sample = moon.sampler(null)
  let low = 0,
    high = 0,
    filled = 0,
    wet = 0
  for (let face = 0; face < 6; face++)
    for (let i = 0; i < 32; i++)
      for (let j = 0; j < 32; j++) {
        const up = direction(face, i, j, 32)
        const { geology: s, heightM, depthM, body, weights } = sample(up)
        const a = bare.sample(up),
          b = flooded.sample(up)
        assert.equal(s.plate, b.plate)
        assert.equal(s.basinMask, b.basinMask)
        assert.equal(s.basinMask, a.basinMask)
        assert.equal(s.depressionM, a.depressionM)
        assert.equal(a.basaltM, 0)
        assert.equal(depthM, 0)
        assert.equal(body, undefined)
        assert.ok(heightM > 0)
        assert.equal(
          weights.reduce((a, b) => a + b),
          255,
        )
        if (s.basinMask > 0.9) low++
        if (heightM > 3500) high++
        if (s.basaltM > 100 && weights[0] > 128) filled++
        if (b.height < 0) wet++
      }
  assert.ok(low > 100 && high > 100 && filled > 100 && wet > 100)
})

test('wear before and after a strike can be inspected independently at the same site', () => {
  const fresh = geology({ ...p, preImpactPct: 0, postImpactPct: 0 })
  const before = geology({ ...p, postImpactPct: 0 })
  const old = geology(p)
  const up = old.impacts.find((c) => c.id === 273).up
  const a = fresh.sample(up),
    b = before.sample(up),
    c = old.sample(up)
  assert.equal(a.preImpactM, 0)
  assert.equal(b.postImpactM, 0)
  assert.equal(a.strikeM, b.strikeM)
  assert.equal(b.strikeM, c.strikeM)
  assert.equal(b.preImpactM, c.preImpactM)
  assert.ok(Math.abs(b.preImpactM) > 1 && c.postImpactM > 10)
  assert.ok(Math.abs(b.height - a.height - b.preImpactM) < 1e-8)
  assert.ok(Math.abs(c.height - b.height - c.postImpactM) < 1e-8)
  assert.equal(c.impactM, c.preImpactM + c.strikeM + c.postImpactM)
  const replay = geology(p)
  for (const c of replay.impacts.slice(0, 16).reverse()) replay.sample(c.up)
  assert.deepEqual(replay.sample(up), c)
})

test('linked sites keep identities across density changes, including a second radius and seed', () => {
  for (const params of [p, { ...p, landSeed: 912, radiusKm: 4120 }]) {
    const full = geology(params),
      sparse = geology({ ...params, impactDensity: 60, craterletsPct: 15 })
    assert.deepEqual(
      full.impacts.filter((c) => c.event < 240 || (c.event >= 30000 && c.event < 30300)),
      sparse.impacts,
    )
    const sites = new Map(full.impacts.map((c) => [c.id, c]))
    assert.equal(sites.size, full.impacts.length)
    assert.deepEqual(
      new Set(full.impacts.map((c) => c.style)),
      new Set(['single', 'pair', 'oblique', 'skip', 'splash']),
    )
    for (const c of full.impacts) {
      const root = sites.get(c.event)
      assert.equal(root.style, c.style)
      assert.equal(root.post, c.post)
      assert.equal(root.pre, c.pre)
      assert.ok(Math.abs(Math.hypot(...c.up) - 1) < 1e-12)
      assert.ok(Math.abs(c.up.reduce((a, x, i) => a + x * c.along[i], 0)) < 1e-12)
      if (c.member) continue
      const group = full.impacts.filter((a) => a.event === c.id)
      if (c.style === 'pair') assert.equal(group.length, 2)
      if (c.style === 'splash') assert.ok(group.length >= 5)
      if (c.style === 'skip') {
        assert.ok(group.length >= 3)
        for (let j = 1; j < group.length; j++) assert.ok(group[j].radiusM < group[j - 1].radiusM)
      }
    }
  }
})

test('an impact group crosses cube faces and remains addressable by its event in both exports', () => {
  const c = moon.impacts.find((c) => c.id === 12441)
  const root = moon.impacts.find((a) => a.id === c.event)
  assert.notEqual(locate(c.up).face, locate(root.up).face)
  for (const site of [root, c]) {
    const { face, x, z } = locate(site.up)
    const addr = [face, Math.floor(x / 1024), Math.floor(z / 1024), 10]
    const f = moon.geologicMap(...addr).features.find((a) => a.id === 'impact/' + site.id)
    assert.equal(f.properties.event, root.id)
    assert.equal(f.properties.member, site.member)
    const tile = moon.surfaceTile(...addr)
    assert.ok(tile.impacts.some((v) => v.id === site.id))
    for (const key of ['preImpactM', 'strikeM', 'postImpactM']) assert.ok(tile.changes[key].some(Boolean))
  }
  const kinds = new Set(moon.geologicMap().features.map((f) => f.properties.kind))
  assert.ok(kinds.has('basalt') && kinds.has('plain') && !kinds.has('coast'))
  const a = moon.surfaceTile(2, 1, 0, 15),
    b = moon.surfaceTile(0, 1, 0, 15)
  for (let j = 0; j <= 64; j++) {
    const p = j * 65 + 64,
      q = 64 - j
    assert.equal(a.heightM[p], b.heightM[q])
    for (const key of new Set([...Object.keys(a.changes), ...Object.keys(b.changes)]))
      assert.equal(a.changes[key]?.[p] ?? 0, b.changes[key]?.[q] ?? 0)
  }
})

test('the maximum survey appends independent populations and preserves every existing ID', () => {
  const dense = geology({ ...p, impactDensity: 500, craterletsPct: 500 })
  const ids = new Map(dense.impacts.map((c) => [c.id, c]))
  assert.equal(dense.impacts.length, ids.size)
  assert.equal(dense.impacts.filter((c) => !c.member).length, 12000)
  for (const c of moon.impacts) assert.deepEqual(ids.get(c.id), c)
  for (const key of ['impactDensity', 'craterletsPct']) assert.throws(() => tileSource({ ...p, [key]: 501 }))
})

test('impact history samples the same stages at inherited points', () => {
  const site = locate(moon.impacts.find((c) => c.id === 242).up)
  const view = windowFor(site, 9)
  const v = (site.z / view.scale - view.top) / 6
  const fine = impactSection(moon.geologyAt, view, v, 512)
  const coarse = impactSection(moon.geologyAt, view, v, 256)
  for (let i = 0; i < 3; i++)
    assert.deepEqual(
      fine[i].filter((_, j) => !(j % 2)),
      coarse[i],
    )
  const [before, worn, fresh] = fine
  assert.ok(before.some((h, i) => Math.abs(h - fresh[i]) > 100))
  assert.ok(worn.some((h, i) => Math.abs(h - fresh[i]) > 10))
})

test('surface families redraw the knobs independently of land seed, liquid, air and camera', () => {
  const p = preset('Mixed coast')
  for (const surfaceFamily of Object.keys(surfaceFamilies)) {
    const draw = varySurface({ ...p, surfaceFamily }, 792)
    assert.deepEqual(varySurface(draw, 792), draw)
    for (const k of [
      'landSeed',
      'radiusKm',
      'coverage',
      'left',
      'right',
      'medium',
      'seed',
      'longitude',
      'tick',
    ])
      assert.equal(draw[k], p[k])
    const other = varySurface(draw, 793)
    assert.notDeepEqual([draw.preImpactPct, draw.postImpactPct], [other.preImpactPct, other.postImpactPct])
  }
  assert.throws(() => varySurface({ ...p, surfaceFamily: 'oops' }, 1))
})
test('deposition flattens older bowls, cover hides old rims and vents keep their identity', () => {
  const dusty = preset('Dust plains')
  const worn = geology(dusty),
    bare = geology({ ...dusty, craterFillPct: 0 })
  const up = worn.impacts.find((c) => c.id === 172).up
  const a = bare.sample(up),
    b = worn.sample(up)
  assert.ok(b.craterSedimentM > 500)
  assert.equal(a.strikeM, b.strikeM)
  assert.ok(Math.abs(b.height - a.height - b.craterSedimentM) < 1e-8)
  assert.ok(moon.impacts.some((c) => c.buried === 1))
  assert.ok(moon.impacts.some((c) => c.buried > 0 && c.buried < 1))
  assert.ok(moon.impacts.every((c) => c.age > 0.16 || !c.buried))
  const v = preset('Volcanic plains'),
    renewed = geology(v),
    exposed = geology({ ...v, resurfacePct: 0 })
  assert.deepEqual(
    renewed.vents,
    exposed.vents.map((v) => ({ ...v, sheetRadius: 4 * v.radius })),
  )
  assert.ok(renewed.vents.length > renewed.impacts.length)
  assert.ok(
    renewed.vents.every((c) => renewed.sample(c.up).blanketM > 0 && exposed.sample(c.up).blanketM === 0),
  )
})
test('ice fractures cross cube charts and export actual ice and relief without liquid', () => {
  const p = preset('Fractured ice'),
    s = tileSource(p)
  assert.equal(s.drainage(), null)
  const f = s.fractures.find((r) => locate(r.curve[0]).face !== locate(r.curve.at(-1)).face)
  const sample = s.sampler(null)
  for (const up of [f.curve[4], f.curve.at(-5)]) {
    const { face, x, z } = locate(up),
      addr = [face, Math.floor(x / 512), Math.floor(z / 512), 9]
    const t = s.surfaceTile(...addr, null)
    assert.ok(t.fractures.some((r) => r.id === f.id))
    assert.ok(t.changes.fractureM.some((v) => v < 0) && t.changes.fractureM.some((v) => v > 0))
    assert.ok(sample(up).weights[3] > 200)
    assert.ok(s.geologicMap(...addr).features.some((r) => r.id === 'fracture/' + f.id))
  }
})

test('seeded vent shapes preserve plate contacts and include both round and irregular forms', () => {
  const params = { ...preset('Snow line'), geology: 'volcanic', ventVariety: 95, wearPct: 45 }
  const model = geology(params)
  const sites = (g) => g.vents.map(({ id, up, radius }) => [id, up, radius])
  assert.deepEqual(sites(model), sites(geology({ ...params, ventVariety: 0 })))
  const other = geology({ ...params, featureSeed: 1 })
  assert.deepEqual(sites(model), sites(other))
  assert.ok(model.vents.some((v, i) => v.form !== other.vents[i].form))
  assert.deepEqual(
    new Set(model.vents.map((v) => v.form)),
    new Set(['cone', 'shield', 'breach', 'caldera', 'resurgent', 'twin', 'fissure']),
  )
  assert.ok(model.vents.some((v) => v.round) && model.vents.some((v) => v.form === 'cone' && !v.round))
  const copy = geology(params)
  assert.deepEqual(copy.vents, model.vents)
  for (const v of model.vents) assert.equal(model.sample(v.up).lavaM, copy.sample(v.up).lavaM)
})

test('giant shields reach beyond the cone and retain their ID and debris on distant tiles', () => {
  const params = { ...preset('Bare rock'), geology: 'volcanic', ventVariety: 95, shieldPct: 100, peakKm: 7 }
  const source = tileSource(params)
  const giants = source.vents.filter((v) => v.shield)
  assert.equal(giants.length, 3)
  const v = giants[0]
  const ordinary = geology({ ...params, shieldPct: 0 })
  const { up, shield } = v
  const s = source.geologyAt(up)
  assert.ok(s.shieldM > 0)
  assert.ok(Math.abs(s.height - ordinary.sample(up).height - s.shieldM) < 1e-7)
  const horizontal = Math.hypot(up[0], up[2])
  const tangent = [up[2] / horizontal, 0, -up[0] / horizontal]
  let found = false
  for (let i = 52; i < 88; i++) {
    const angle = ((shield.extentM / source.radiusM) * i) / 100
    const point = up.map((a, k) => a * Math.cos(angle) + tangent[k] * Math.sin(angle))
    const sample = source.geologyAt(point)
    if (sample.talusM < 1) continue
    assert.ok(sample.looseM >= sample.talusM && sample.shieldM >= sample.talusM)
    const { face, x, z } = locate(point)
    const addr = [face, Math.floor(x / 256), Math.floor(z / 256), 8]
    const tile = source.surfaceTile(...addr, null)
    assert.ok(tile.changes.talusM.some(Boolean))
    assert.ok(tile.vents.some((vent) => vent.id === v.id))
    const record = source.geologicMap(...addr).features.find((r) => r.id === 'vent/' + v.id)
    assert.deepEqual(record.properties.shield, shield)
    assert.equal(record.properties.form, v.form)
    found = true
    break
  }
  assert.ok(found)
})

test('regional volcanic deposits have stable intraplate sites, bounded counts and signed ground relief', () => {
  const p = {
    ...preset('Bare rock'),
    landSeed: 29,
    radiusKm: 6371,
    geology: 'volcanic',
    ventVariety: 95,
    provincePct: 100,
    peakKm: 5,
    wearPct: 65,
  }
  const source = tileSource(p)
  const fields = source.vents.filter((v) => v.type === 'province')
  assert.deepEqual(
    new Set(fields.map((v) => v.form)),
    new Set(['peak field', 'summit basin', 'caldera complex', 'basalt steps', 'flood basalt']),
  )
  const bare = geology({ ...p, provincePct: 0 })
  const few = geology({ ...p, provincePct: 40 })
  assert.deepEqual(few.vents, [...bare.vents, ...fields.slice(0, 2)])
  const other = geology({ ...p, featureSeed: 17 })
  assert.deepEqual(
    other.vents.slice(-5).map((v) => v.up),
    fields.map((v) => v.up),
  )
  for (const v of fields) {
    const sample = source.geologyAt(v.up)
    assert.deepEqual(v.plates, [sample.plate])
    assert.ok(sample.provinceM > 0)
    assert.ok(Math.abs(sample.height - bare.sample(v.up).height - sample.provinceM) < 1e-7)
    const { face, x, z } = locate(v.up)
    const addr = [face, Math.floor(x / 128), Math.floor(z / 128), 7]
    const tile = source.surfaceTile(...addr, null)
    assert.ok(tile.changes.provinceM.some(Boolean))
    assert.ok(tile.vents.some((vent) => vent.id === v.id))
    const record = source.geologicMap(...addr).features.find((r) => r.id === 'vent/' + v.id)
    assert.equal(record.properties.form, v.form)
  }
})
