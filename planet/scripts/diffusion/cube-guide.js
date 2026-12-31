import { writeFileSync } from 'node:fs'
import { direction } from '../../src/cube.js'
import { tileSource } from '../../src/tiles.js'
import { preset } from '../../src/model.js'

const params = preset('Snow line')
if (process.argv[3]) params.geology = process.argv[3]
const source = tileSource(params)
const values = []
// 112 interior samples plus 24 of real spherical context on all sides.
// Continue each tangent chart across its boundary to condition the halo.
for (let face = 0; face < 6; face++)
  for (let y = -24; y < 136; y++)
    for (let x = -24; x < 136; x++) {
      let sum = 0
      for (const a of [0.25, 0.75])
        for (const b of [0.25, 0.75]) sum += source.ground(direction(face, x + a, y + b, 112))
      values.push(sum / 4)
    }
writeFileSync(
  process.argv[2],
  JSON.stringify({ terrainId: source.terrainId, seed: params.landSeed, geology: params.geology, values }),
)
