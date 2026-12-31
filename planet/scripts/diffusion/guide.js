import { writeFileSync } from 'node:fs'
import { direction, pages } from '../../src/cube.js'
import { tileSource } from '../../src/tiles.js'
import { savedSite, tangentAxes } from './scenario.js'
import { input } from './input.js'
import { sites, plateSites, windowFor } from '../../src/review.js'

// For this experiment the centre of +Z is pixel boundary (0,0).
// A model pixel spans 90 m along the equator. Rows increase southwards.
const { params, review } = input(process.argv[4])
const source = tileSource(params)
const name = process.argv[2]
const saved = name === 'saved'
const seam = name === 'seam'
if (!['coast', 'ridge', 'seam', 'saved'].includes(name)) throw Error('Use coast, ridge, seam or saved')
const site = saved
  ? savedSite(review)
  : ['plates', 'volcanic'].includes(params.geology)
    ? plateSites[name]
    : seam ? { ...sites.seam, z: 21952 } : sites[name]
// Keep the eight-tile footprint within the 92 km prediction as radius changes.
const level = Math.max(0, Math.min(13, Math.floor(6 + Math.log2(6371 / params.radiusKm))))
const view = windowFor(site, level)
const pixels = (source.radiusM * Math.PI) / 2 / 90
const at = (t) => Math.round((t / pages - 0.5) * pixels)
const x = seam || saved ? -512 : at((view.left + 4) * view.scale) - 512
const y = seam || saved ? -512 : at((view.top + 3) * view.scale) - 512
const i = Math.floor(y / 256) - 96,
  j = Math.floor(x / 256) - 96
// Sample a wide halo of real terrain around the window. Average 16
// samples per coarse input cell, each 256 model pixels across.
// For the seam experiment rotate +Z into the centre of the shared window.
// One model raster covers both charts, including the rotated +X tiles.
const up = view.position(0.5, 0.5)
const q = Math.SQRT1_2
const axes = saved ? tangentAxes(up) : seam ? [[q, -q, 0], [q * up[2], q * up[2], -2 * q * up[0]], up] : null
function toBody(v) {
  if (!axes) return v
  return up.map((_, d) => v[0] * axes[0][d] + v[1] * axes[1][d] + v[2] * axes[2][d])
}
const values = []
for (let row = i; row < i + 192; row++)
  for (let col = j; col < j + 192; col++) {
    let m = 0
    for (let a = 0; a < 4; a++)
      for (let b = 0; b < 4; b++) {
        m += source.ground(
          toBody(
            direction(4, pixels / 2 + col * 256 + a * 64 + 32, pixels / 2 + row * 256 + b * 64 + 32, pixels),
          ),
        )
      }
    values.push(m / 16)
  }
writeFileSync(
  process.argv[3],
  JSON.stringify({
    site: name,
    params,
    level,
    target: site,
    axes,
    terrainId: source.terrainId,
    seed: params.landSeed,
    geology: params.geology,
    i,
    j,
    x,
    y,
    pixels,
    values,
  }),
)
