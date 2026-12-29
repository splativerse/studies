import { field } from '../src/field.js'
import { preset } from '../src/model.js'
import { fitSurface, reconstruct, errors } from '../src/gaussian.js'
import { writeFile } from 'node:fs/promises'
const results = []
for (const [name, t, pores = 0] of [
  ['Swell over a shelf', 1],
  ['Wind fetch', 12],
  ['Passing wave group', 18],
  ['Freezing lake', 1],
  ['Titan freeze', 1],
  ['Titan freeze', 1, 15],
]) {
  const p = { ...preset(name), pores }
  const model = field(p, 1729, 160)
  const f = model.frame(t)
  const { env: e, col } = f.transport
  const fits = [384, 1024, 2304].map((count) => {
    const rows = fitSurface(f, p, 1729, count)
    return { count, ...errors(f, reconstruct(rows, p.span), p.span) }
  })
  results.push({
    name,
    seed: 1729,
    t,
    pores,
    T: e.T,
    air: e.air,
    ice: e.ice,
    frozen: e.frozen,
    bedIce: e.bedIce,
    cover: e.cover,
    peakHs: Math.max(...col.map((c) => c.hs)),
    budget: f.budget,
    heatResidual: e.balanceJ,
    fits,
  })
}
console.table(
  results.map(({ name, t, pores, T, air, cover, bedIce, budget, fits }) => ({
    name,
    t,
    pores,
    T,
    air,
    cover,
    bedIce,
    leaving: budget.outgoing,
    RMS: fits[1].heightRMS,
  })),
)
if (process.argv.includes('--examples'))
  await writeFile('examples/transfer.json', JSON.stringify(results, null, 2) + '\n')
