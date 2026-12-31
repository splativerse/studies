import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { experiment } from '../../src/model.js'
import { render } from '../../src/render.js'
import { png } from '../../../atmos/src/packet.js'
import { projector } from '../../../atmos/src/projection.js'
import { eddyField } from '../../../atmos/src/eddies.js'

const { worlds } = JSON.parse(readFileSync(new URL('measure.json', import.meta.url)))
const out = process.argv[2] ?? 'out/polar'
const n = Number(process.argv[3] ?? 768)
mkdirSync(out, { recursive: true })
const counts = {}
for (const world of ['jupiter', 'earth']) {
  const p = worlds[world].params
  const base = experiment(p)
  const camera = world === 'jupiter' ? [0, 90, 1.62] : [0, 10, 1]
  let original
  for (const treatment of ['original', 'tracer', 'fine']) {
    let control, filtered
    for (const solver of treatment === 'tracer'
      ? ['burgers', 'projected']
      : ['burgers', 'filtered', 'projected']) {
      const key = [world, treatment, solver].join('-')
      const start = performance.now()
      const model = experiment(p, {
        terrain: base.terrain,
        source: base.source,
        projectVelocity: solver !== 'burgers' ? projector({ project: solver === 'projected' }) : undefined,
        eddyField:
          treatment === 'original' ? undefined : (f) => eddyField(f, { withSpin: treatment === 'fine' }),
      })
      const side = model.frame(64)[1]
      const sim = performance.now()
      const rgba = render(side.field, n, camera[0], 'cloud', camera[1], camera[2])
      console.log(
        key,
        side.count,
        'frame',
        Math.round(sim - start),
        'render',
        Math.round(performance.now() - sim),
      )
      original ??= side.sites
      control ??= side.sites
      if (solver === 'filtered') filtered = side.sites
      function switches(from) {
        let occupancy = 0,
          type = 0
        for (const s of side.sites) {
          const old = from[s.id]
          assert.equal(old.seed, s.seed)
          assert.deepEqual(old.xyz, s.xyz)
          if (!!old.recipe !== !!s.recipe) occupancy++
          else if (s.recipe && old.kind !== s.kind) type++
        }
        return { occupancy, type }
      }
      counts[key] = {
        cloudy: side.count,
        vsOriginal: switches(original),
        vsSameTracerBurgers: switches(control),
        vsFiltered: filtered ? switches(filtered) : undefined,
      }
      const bytes = png(rgba, n)
      writeFileSync(join(out, key + '.png'), bytes)
    }
  }
}
writeFileSync(join(out, 'counts.json'), JSON.stringify(counts, null, 2) + '\n')
