import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const here = fileURLToPath(new URL('.', import.meta.url))
const run = (name, ...args) => execFileSync(process.execPath, [join(here, 'compare.mjs'), name, ...args])
for (const [name, preset, max] of [
  ['atmos', 'Towering cumulus', 0.003],
  ['mundus', 'Mixed coast', 0.0001],
  ['hydros', 'Swell over a shelf', 0.0001],
  ['botanist', 'Prairie', 0.002],
  ['lithos', 'Sandstone ledges', 0.003],
  ['cosmos', 'Galaxy group', 0.004],
  ['nebulae', 'Stellar nursery', 0.004],
  ['nebulae', 'Dark nebula', 0.004],
  ['astra', 'O3V', 0.004],
  ['orbis', 'Growth paths', 0.004],
  ['sonus', 'Martian wind', 0.00001],
  ['animalia', 'Raven echo', 0.00001],
])
  test(name + ' / ' + preset, () => {
    const out = join(here, 'build/check', name, preset)
    run(name, '--out', out, '--preset', preset, '--size', '192', '--seed', '414', '--js-only')
    run(name, '--target', out, '--out', out)
    const { target, errors } = JSON.parse(readFileSync(join(out, 'report.json')))
    assert(errors.rmse < max, JSON.stringify(errors))
    assert(errors.relativeL2 !== null)
    if (name === 'lithos') assert(target.stats.fitIoU > 0.9)
    if (target.kernel === 'atlas') assert(target.stats.curves > 0)
  })

test('binaural thunder preserves channel heights, ear signals and the reflection feed', () => {
  const out = join(here, 'build/check/sonus/cloud-head')
  run('sonus', '--out', out, '--preset', 'In-cloud roll', '--seed', '1729',
    '--set', 'binaural=1', '--set', 'yaw=30', '--js-only')
  run('sonus', '--target', out, '--out', out)
  const { target, errors } = JSON.parse(readFileSync(join(out, 'report.json')))
  assert.equal(target.version, 2)
  assert.equal(target.length, 3 * readFileSync(join(out, 'input.bin')).readFloatLE(0))
  assert(errors.relativeL2 !== null && errors.relativeL2 < 0.0001)
})

test('isolating point and covariance splats disables sweeps', () => {
  for (const kernel of ['point', 'classic']) {
    const out = join(here, 'build/check', kernel)
    run(
      'cosmos',
      '--preset',
      'Galaxy cluster',
      '--size',
      '128',
      '--seed',
      '71',
      '--out',
      out,
      '--set',
      'kernel=' + kernel,
    )
    const { target, errors } = JSON.parse(readFileSync(join(out, 'report.json')))
    assert.equal(target.stats.curves, 0)
    assert(errors.rmse < 0.004)
  }
})
