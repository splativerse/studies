// Offline fixture builder. The tile source itself has no filesystem dependency.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { deflateSync } from 'node:zlib'
import { preset } from '../src/model.js'
import { families } from '../src/surface.js'
import { tileSource, overview } from '../src/tiles.js'

function heights(source) {
  // Bodies regions --heights, NOT Ray's dry float32 height map.
  const n = 720 * 360,
    plain = Buffer.alloc(2 * n),
    length = Buffer.alloc(4)
  length.writeUInt32BE(plain.length)
  let prev = 0
  const samples = overview(source)
  for (let k = 0; k < n; k++) {
    const h = samples[k]
    const value = h <= 0 ? -32768 : Math.round(h)
    if (!Number.isFinite(value) || value > 32767) throw Error('Invalid Standpoint elevation')
    const delta = value - prev
    plain[k] = delta >> 8
    plain[k + n] = delta
    prev = value
  }
  const header = Buffer.from('heights 1\nsize 720 360\nnote ' + source.terrainId + '\ndata\n')
  return Buffer.concat([header, length, deflateSync(plain)])
}

export async function buildTiles(args) {
  const { values } = parseArgs({
    args,
    options: {
      input: { type: 'string' },
      out: { type: 'string' },
      tile: { type: 'string', multiple: true },
      geology: { type: 'boolean' },
      surface: { type: 'boolean' },
      heights: { type: 'boolean' },
    },
  })
  if (!values.input || !values.out || (!values.tile && !values.heights && !values.geology))
    throw Error('Use --input planet.json --out directory with --tile face,x,z,level, --geology or --heights')
  if (values.surface && !values.tile) throw Error('--surface needs at least one --tile')
  const saved = JSON.parse(await readFile(values.input, 'utf8'))
  if (saved.tool !== 'Mundus' || saved.version !== 1) throw Error('Expected a v1 planet')
  const params = { ...preset(saved.params.world), ...saved.params }
  const source = tileSource(params)
  const json = (key, v) => (ArrayBuffer.isView(v) ? Array.from(v) : v)
  // A fresh directory prevents accidental mixing of epochs or terrain revisions.
  await mkdir(values.out)
  const save = (name, data) => writeFile(join(values.out, name), data)
  await save('planet.json', JSON.stringify({ ...saved, params }, null, 2))
  if (values.geology) await save('geology.geojson', JSON.stringify(source.geologicMap()))
  if (values.heights) await save('standpoint.heights', heights(source))
  if (values.tile) {
    const network = source.drainage()
    if (network) await save('basins.json', JSON.stringify({ terrainId: source.terrainId, ...network }, json))
    for (const address of values.tile) {
      if (!/^\d+,\d+,\d+,\d+$/.test(address)) throw Error('Expected face,x,z,level')
      const tile = source.tile(...address.split(',').map(Number))
      const name = [...tile.home, tile.level].join('-')
      if (values.geology)
        await save(name + '.geojson', JSON.stringify(source.geologicMap(...tile.home, tile.level)))
      if (tile.request) await save(name + '.request.json', JSON.stringify(tile.request) + '\n')
      if (values.surface) {
        const { materials, heightM, ...fields } = source.surfaceTile(...tile.home, tile.level)
        const file = name + '.rgba'
        await save(file, materials)
        await save(
          name + '.surface.json',
          JSON.stringify(
            { ...fields, texture: { file, families, width: 65, height: 65, format: 'RGBA8' } },
            json,
          ),
        )
      }
      const { request, ...layers } = tile
      await save(name + '.json', JSON.stringify(layers, json))
    }
  }
  return source.terrainId
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  console.log(await buildTiles(process.argv.slice(2)))
