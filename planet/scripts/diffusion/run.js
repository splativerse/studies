// Offline CPU runner. Write each planet into a new directory so a stale
// raster can never be silently reused for different inputs.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { scenario, savedSite } from './scenario.js'

const work = join(import.meta.dirname, '../../../out/diffusion')
const { values: args } = parseArgs({
  options: {
    input: { type: 'string' },
    'land-seed': { type: 'string' },
    site: { type: 'string' },
    model: { type: 'string', default: join(work, 'terrain-90m.gguf') },
    python: { type: 'string', default: join(work, 'venv/bin/python') },
    out: { type: 'string' },
    help: { type: 'boolean', short: 'h' },
  },
})
const usage = `node planet/scripts/diffusion/run.js --input planet.json --out NEW_DIR
  [--model checkpoint.gguf] [--python path/to/python] [--land-seed UINT32] [--site saved|coast|ridge|seam]
Generates six coarse faces. Add --site for a 90 m prediction and an offline comparison.
--model also accepts the local 90 m SafeTensors directory. See scripts/diffusion/README.md.`
if (args.help) {
  console.log(usage)
  process.exit(0)
}
const { input, model, out, site } = args
if (!input || !model || !out || (site !== undefined && !['saved', 'coast', 'ridge', 'seam'].includes(site)))
  throw Error(usage)
const saved = scenario(JSON.parse(readFileSync(input, 'utf8')), args['land-seed'])
if (site === 'saved') savedSite(saved.review)
if (!statSync(model).isDirectory() && !model.endsWith('.gguf')) throw Error('Expected a GGUF or directory')
mkdirSync(out)
const file = (name) => join(out, name)
const planet = file('planet.json')
writeFileSync(planet, JSON.stringify(saved, null, 2) + '\n')
console.log(saved.params.world, 'land seed', saved.params.landSeed, 'model', model)
function run(script, ...params) {
  const exe = script.endsWith('.py') ? args.python : process.execPath
  execFileSync(exe, [join(import.meta.dirname, script), ...params], {
    env: {
      ...process.env,
      HF_HUB_OFFLINE: '1',
      OPENBLAS_NUM_THREADS: '1',
      MPLCONFIGDIR: join(work, 'mpl'),
      NUMBA_CACHE_DIR: join(work, 'numba'),
    },
    stdio: 'inherit',
  })
}
const cube = file('cube.json')
const coarse = file('cube.f32')
run('cube-guide.js', cube, planet)
run('cube.py', model, cube, coarse)
run('check-cube.js', cube, coarse)
if (site) {
  const guide = file(site + '.json')
  const raw = file(site + '.f32')
  const page = file(site + '.html')
  run('guide.js', site, guide, planet)
  run('generate.py', model, guide, raw)
  run('compare.js', guide, raw, cube, coarse, page)
  console.log('Open', page)
}
