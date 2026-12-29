import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { defaults, studies } from '../src/model.js'
import { cloud } from '../src/volume.js'
import { fit } from '../src/gaussian.js'
import { layout, split } from '../src/packet.js'
const root = process.argv[2]
if (!root) throw Error('Pass a new directory, e.g. npm run corpus -- /tmp/atmos-cases')
await mkdir(root)
const cases = []
for (const seed of [7, 199, 381, 1123, 101, 509, 1729]) {
  for (const [study, [changes]] of Object.entries(studies)) {
    const v = cloud(seed, { ...defaults, ...changes }, 64)
    const f = fit(v, 4)
    const name = split(seed) + '/' + seed + '-' + study.toLowerCase().replaceAll(' ', '-')
    const path = join(root, name)
    await mkdir(path, { recursive: true })
    // Each row uses local x-fastest offsets. Keep the negative blocks in
    // extinction.f32 so callers can train a separate occupancy classifier.
    const patches = new Float32Array(f.count * 64)
    let index = 0
    for (let i = 0; i < f.count; i++) {
      const [x, y, z] = f.cells.subarray(3 * i, 3 * i + 3)
      for (let k = z; k < z + 4; k++)
        for (let j = y; j < y + 4; j++) {
          const start = x + v.n * (j + v.n * k)
          patches.set(v.sigma.subarray(start, start + 4), index)
          index += 4
        }
    }
    const meta = {
      ...layout(v, f),
      study,
      patches:
        'patches.f32 has one 4x4x4 block per Gaussian, X fastest. Excludes empty blocks. The complete field includes those negatives.',
    }
    for (const [file, data] of Object.entries({
      'manifest.json': JSON.stringify(meta, null, 2),
      'extinction.f32': v.sigma,
      'patches.f32': patches,
      'blocks.u16': f.cells,
      'gaussians.f32': f.rows,
    }))
      await writeFile(join(path, file), data)
    cases.push({ study, seed, split: meta.split, name, count: f.count })
  }
}
await writeFile(join(root, 'cases.json'), JSON.stringify(cases, null, 2))
console.log(
  cases.length,
  'cases,',
  cases.reduce((n, c) => n + c.count, 0),
  'occupied patches',
)
