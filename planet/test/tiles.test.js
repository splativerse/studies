import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { buildTiles } from '../scripts/tiles.js'
import { readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { inflateSync } from 'node:zlib'
import { preset } from '../src/model.js'
import { direction, owner, pages } from '../src/cube.js'
import { tileSource } from '../src/tiles.js'

const p = preset('Snow line')
const source = tileSource(p)
const coast = [4, 29555, 32768, 0]
const at = (t, i, j) => t.heightM[65 * j + i]
test('any child can be requested first and preserves every coincident parent vertex', () => {
  const [face, x, z] = coast
  const children = []
  for (const i of [3, 1, 0, 2]) children[i] = source.tile(face, x - 1 + (i % 2), z + (i >> 1), 0, null)
  const parent = source.tile(face, x >> 1, z >> 1, 1, null)
  assert.equal(parent.request.surveyLevel, 1)
  assert.equal(parent.request.halo, undefined)
  for (let k = 0; k < 4; k++) {
    for (let j = 0; j <= 32; j++)
      for (let i = 0; i <= 32; i++)
        assert.equal(at(children[k], 2 * i, 2 * j), at(parent, 32 * (k % 2) + i, 32 * (k >> 1) + j))
  }
  for (let i = 0; i <= 64; i++) {
    assert.equal(at(children[0], 64, i), at(children[1], 0, i))
    assert.equal(at(children[1], i, 64), at(children[3], i, 0))
  }
  const { cells, halo, reliefM, profileM } = children[1].request
  assert.ok(cells.some((c) => c[6] > 0 && c[6] < 1))
  assert.equal(halo.length, 36)
  for (let i = 0; i < 64; i++) {
    assert.equal(cells[i].length, 7)
    assert.ok(cells[i].every(Number.isFinite))
    assert.equal(reliefM[i].length, 4)
    assert.equal(profileM[i].length, 12)
    assert.equal(cells[i][6], [cells[i][3], ...reliefM[i]].filter((h) => h <= 0).length / 5)
  }
})
test('all twelve cube seams and eight vertices close exactly, including rotated halo ownership', () => {
  const seen = new Map()
  for (let face = 0; face < 6; face++) {
    const t = source.tile(face, 0, 0, 16, null)
    assert.equal(t.request, null)
    for (let j = 0; j <= 64; j++)
      for (let i = 0; i <= 64; i++) {
        if (i > 0 && i < 64 && j > 0 && j < 64) continue
        const key = direction(face, i, j, 64).join(',')
        const entry = seen.get(key) ?? { height: at(t, i, j), count: 0 }
        assert.equal(entry.height, at(t, i, j))
        entry.count++
        seen.set(key, entry)
      }
  }
  const shared = Array.from(seen.values())
  assert.equal(shared.filter((a) => a.count === 3).length, 8)
  assert.equal(shared.filter((a) => a.count === 2).length, 12 * 63)
  // Right edge of +Y folds onto the north edge of +X with reversed x.
  const north = source.tile(2, pages - 1, 123, 0, null)
  const east = source.tile(0, pages - 1 - 123, 0, 0, null)
  for (let i = 0; i <= 64; i++) assert.equal(at(north, 64, i), at(east, 64 - i, 0))
  for (let i = 0; i < 8; i++) assert.deepEqual(north.request.halo[11 + 2 * i], east.request.cells[7 - i])
  assert.deepEqual(owner(2, -1, -1, 64), [2, 0, 0])
})
test('one planetary spill graph routes across faces independently of the tile footprint', () => {
  const { width: w, heightM, receiver, outlet, spillM, areaM2 } = source.drainage()
  let crossings = 0
  for (let i = 0; i < receiver.length; i++) {
    assert.ok(heightM[outlet[i]] <= 0)
    if (receiver[i] === -1) {
      assert.ok(heightM[i] <= 0)
      continue
    }
    assert.ok(areaM2[receiver[i]] >= areaM2[i] && areaM2[i] > 0)
    assert.ok(spillM[i] >= heightM[i] && spillM[i] >= spillM[receiver[i]])
    if (Math.floor(i / (w * w)) !== Math.floor(receiver[i] / (w * w))) crossings++
    let k = i
    for (let j = 0; receiver[k] !== -1; j++) {
      assert.ok(j < receiver.length)
      k = receiver[k]
    }
    assert.equal(k, outlet[i])
  }
  assert.ok(crossings > 0)
})
test('weather changes independently of tile identity, restart and visit order', () => {
  const first = source.tile(...coast)
  const later = source.tile(...coast, 1000001.5)
  assert.notDeepEqual(later.climate, first.climate)
  assert.deepEqual(later.request, first.request)
  assert.deepEqual(later.basinIds, first.basinIds)
  assert.deepEqual(source.tile(...coast), first)
  const restart = tileSource({ ...p, longitude: 81 })
  assert.deepEqual(restart.tile(...coast), first)
  assert.deepEqual(restart.drainage(), source.drainage())
  const other = tileSource({ ...p, landSeed: 81, radiusKm: 2500 })
  assert.notEqual(other.terrainId, source.terrainId)
  assert.notDeepEqual(other.tile(...coast, null).heightM, first.heightM)
  const bare = tileSource(preset('Bare rock')).tile(...coast)
  assert.equal(bare.climate, null)
  assert.equal(bare.basinIds, null)
  assert.ok(bare.heightM.every((h) => h > 0))
  assert.throws(() => tileSource(preset('Wide belts')))
  for (const address of [
    [-1, 0, 0],
    [5, pages, 0],
    [4, 1, 0, 16],
    [3, 1.2, 3],
    [1, 0, 0, -1],
  ])
    assert.throws(() => source.tile(...address))
})
test('the Standpoint heights stream and requests sample the same signed field', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'mundus-tiles-')),
    out = join(folder, 'fixture')
  try {
    await buildTiles([
      '--input',
      fileURLToPath(new URL('../examples/snow.json', import.meta.url)),
      '--out',
      out,
      '--heights',
      '--tile',
      coast.join(','),
    ])
    const raw = readFileSync(join(out, 'standpoint.heights'))
    assert.ok(raw.toString('ascii', 0, 64).startsWith('heights 1\nsize 720 360\n'))
    const start = raw.indexOf('\ndata\n') + 6
    const data = inflateSync(raw.subarray(start + 4))
    const n = 720 * 360
    assert.equal(raw.readUInt32BE(start), 2 * n)
    assert.equal(data.length, 2 * n)
    let h = 0
    for (let k = 0; k < n; k++) {
      h = ((h + ((data[k] << 8) | data[k + n])) << 16) >> 16
      if (k % 811 && k !== n - 1) continue
      const lat = ((Math.floor(k / 720) - 179.5) * Math.PI) / 360,
        lon = (((k % 720) - 359.5) * Math.PI) / 360
      const value = source.ground([
        Math.cos(lat) * Math.sin(lon),
        Math.sin(lat),
        Math.cos(lat) * Math.cos(lon),
      ])
      assert.equal(h, value <= 0 ? -32768 : Math.round(value))
    }
    const req = JSON.parse(readFileSync(join(out, coast.join('-') + '.request.json')))
    assert.deepEqual(req, source.tile(...coast).request)
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})
