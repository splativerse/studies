// Freeze trusted local inputs. The consumer only needs the shader, its
// packed buffers and dispatch description. JavaScript stays on the authoring side.
import { parseArgs } from 'node:util'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { modules, recipe, metrics } from './compare.mjs'
import { recipe as plantRecipe, pack } from '../plantae/vulkan/study.mjs'
import { grow } from '../plantae/src/grow.js'
import { studies } from '../plantae/src/model.js'

const here = fileURLToPath(new URL('.', import.meta.url))
const string = { type: 'string' },
  flag = { type: 'boolean' }
const { values: args, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    seed: string,
    preset: string,
    input: string,
    set: { ...string, multiple: true },
    size: string,
    out: string,
    check: flag,
    all: flag,
  },
})
const [study] = positionals
if (
  positionals.length > 1 ||
  (study && (!Object.hasOwn(modules, study) || args.all)) ||
  (!study && ['preset', 'set', 'seed', 'input', 'size'].some((k) => k in args))
)
  throw Error('Use engine.mjs [STUDY --preset NAME --seed N --set key=value | --all] [--out DIR] [--check]')
const root = resolve(args.out ?? join(here, 'build', study ? 'case' : args.all ? 'catalog' : 'engine'))
const save = (path, v) => writeFileSync(path, JSON.stringify(v, null, 2) + '\n')
const examples = {
  botanist: 'Prairie',
  lithos: 'Desert strata',
  atmos: 'Towering cumulus',
  planet: 'Mixed coast',
  hydros: 'Swell over a shelf',
  orbis: 'Growth paths',
  astra: 'O3V',
  nebulae: 'Stellar nursery',
  cosmos: 'Galaxy group',
  sonus: 'Martian wind',
  animalia: 'Raven echo',
}

function plant(options, stand) {
  const resolved = plantRecipe(options)
  const { seed, p, s, preset } = resolved
  let expected
  if (stand) expected = { plants: 107, poseRecords: 107, bladeRecords: 1856, organs: 53 }
  else if (s.mode === 'Solo') {
    const js = grow(seed, p)
    expected = {
      axes: js.axes.length + js.shed.axes.length,
      approximateAxes: !!js.mat,
      live: js.leaves.length,
      pending: js.condition.pending ?? 0,
      shed: js.shed.leaves.length,
    }
  }
  return {
    module: 'plantae',
    preset,
    seed,
    parameters: p,
    settings: s,
    kernel: 'plantae',
    data: pack(options, resolved),
    expected,
  }
}

function checkPlant(t, result) {
  assert(result.kinds && result.checkedVertices > 0)
  const e = t.expected
  if (e?.axes !== undefined) {
    if (e.approximateAxes) assert(Math.abs(result.axes - e.axes) < 0.05 * e.axes)
    else assert.equal(result.axes, e.axes)
    const total = e.live + e.shed + e.pending
    assert.equal(result.live + result.shed + result.pending, total)
    assert(Math.abs(result.live - e.live) <= 0.02 * total)
    assert(Math.abs(result.pending - e.pending) <= 0.02 * total)
  } else if (e) for (const [key, value] of Object.entries(e)) assert.equal(result[key], value, key)
  return result
}

function check(t, values) {
  const run = spawnSync(join(here, 'build/kernel'), t.argv, { cwd: here, maxBuffer: 128 << 20 })
  if (run.error) throw run.error
  if (run.status !== 0 || run.stderr.length) throw Error(run.stderr.toString() || 'Vulkan runner failed')
  if (t.kernel === 'plantae') return checkPlant(t, JSON.parse(run.stdout))
  assert.equal(run.stdout.length, values.byteLength)
  const gpu = new Float32Array(run.stdout.buffer, run.stdout.byteOffset, values.length)
  const error = metrics(values, gpu)
  // Flux can dwarf geometry. Check the channels separately in the field case.
  if (t.kernel === 'field')
    for (let i = 0; i < gpu.length; i++) {
      if (i % 22 >= 10) assert.equal(gpu[i], values[i])
      else assert(Math.abs(gpu[i] - values[i]) < 1e-5 * (1 + Math.abs(values[i])))
    }
  if (t.kernel === 'claims') assert.equal(error.maxAbs, 0)
  else
    assert(
      error.maxAbs < 1e-5 || (error.relativeL2 !== null && error.relativeL2 < 1e-4),
      JSON.stringify(error),
    )
  return error
}

const reports = []
async function emit(name, options, path, stand = false) {
  const dir = join(root, path)
  mkdirSync(dir, { recursive: true })
  const group = modules[name]
  let target
  if (name === 'plantae') target = plant(options, stand)
  else {
    const adapter = await import('./' + group + '.mjs')
    const r = recipe(name, adapter, options)
    target = { ...r, ...adapter[group](name, r.preset, r.parameters, r.width, true) }
  }
  const { data, values, passes, local = 64, ...meta } = target
  const input = join(dir, 'input.bin')
  const t = { version: 1, ...meta, inputBytes: data.byteLength }
  if (name === 'plantae') t.argv = ['--plantae', '../plantae/vulkan/build', relative(here, input)]
  else {
    assert(data.every(Number.isFinite) && values.length && values.every(Number.isFinite))
    t.groups = passes.map((n) => Math.ceil(n / local))
    t.outputFloats = values.length
    t.argv = [
      'build/' + t.kernel + '.comp.spv',
      relative(here, input),
      String(t.outputFloats),
      String(t.scratch),
      ...t.groups.map(String),
    ]
    writeFileSync(join(dir, 'reference.bin'), values)
  }
  writeFileSync(input, data)
  save(join(dir, 'case.json'), t)
  console.log(name, t.preset, path)
  const result = args.check ? check(t, values) : undefined
  reports.push({ path, module: name, preset: t.preset, kernel: t.kernel, result })
}

if (study) await emit(study, args, '')
else {
  for (const name of Object.keys(modules)) {
    const presets =
      name === 'plantae'
        ? Object.keys(studies)
        : args.all
          ? (await import('./' + modules[name] + '.mjs')).catalogs[name]
          : [examples[name]]
    for (const [i, preset] of presets.entries())
      await emit(name, { preset, seed: 42, size: 192 }, presets.length === 1 ? name : name + '/' + i)
  }
  await emit(
    'plantae',
    { preset: 'Prairie grass', seed: 42, set: ['mode=Stand', 'grassDensity=70', 'reproduction=Seed heads'] },
    'plantae/stand',
    true,
  )
  if (args.check)
    assert.equal(
      reports.reduce((bits, r) => bits | (r.result.kinds ?? 0), 0),
      63,
    )
}
save(join(root, 'index.json'), reports)
console.log(reports.length, args.check ? 'verified' : 'written', root)
