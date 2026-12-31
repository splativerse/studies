// Compare the same scene on the same device, alternating which path runs first.
import { strict as assert } from 'node:assert'
import { join } from 'node:path'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { render } from './study.mjs'

const dir = mkdtempSync(join(tmpdir(), 'plantae-bench-'))
const runs = { shared: [], regrown: [] }
for (let i = 0; i < 6; i++) {
  for (const path of i % 2 ? ['regrown', 'shared'] : ['shared', 'regrown']) {
    const result = render({
      preset: 'Prairie grass',
      seed: 42,
      size: 768,
      repeat: 61,
      set: ['mode=Stand', 'reproduction=Seed heads', 'grassDensity=70'],
      preview: join(dir, path + '.png'),
      regrow: path === 'regrown',
    })
    runs[path].push(result)
    for (const key of ['gpu', 'plants', 'drawnBlades', 'verticesPerPass', 'viewM']) {
      assert.equal(result[key], runs.shared[0][key])
    }
  }
}
console.log('PNGs in ' + dir)
for (const [name, rows] of Object.entries(runs)) {
  const { gpu, plants, records, bladeRecords, poseRecords, drawnBlades, verticesPerPass } = rows[0]
  console.log(name, { gpu, plants, records, bladeRecords, poseRecords, drawnBlades, verticesPerPass })
  console.table(rows.map(({ growMs, drawMs, totalMs }) => ({ growMs, drawMs, totalMs })))
  for (const key of ['growMs', 'drawMs', 'totalMs']) {
    const values = rows.map((x) => x[key]).sort((a, b) => a - b)
    console.log(key, 'median', (values[2] + values[3]) / 2, 'range', values[0], values[5])
  }
}
