// Local only. A target freezes the input and reference output for one kernel.
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const here = fileURLToPath(new URL('.', import.meta.url))
export const modules = {
  plantae: 'plantae',
  botanist: 'terrain',
  lithos: 'terrain',
  atmos: 'fluids',
  mundus: 'mundus',
  hydros: 'fluids',
  orbis: 'atlas',
  astra: 'atlas',
  nebulae: 'atlas',
  cosmos: 'atlas',
  sonus: 'acoustics',
  animalia: 'acoustics',
}
const readJSON = (path) => JSON.parse(readFileSync(path, 'utf8'))
const saveJSON = (path, data) => writeFileSync(path, JSON.stringify(data, null, 2) + '\n')

function options() {
  const string = { type: 'string' },
    flag = { type: 'boolean' }
  return parseArgs({
    options: {
      preset: string,
      seed: string,
      set: { ...string, multiple: true },
      size: string,
      input: string,
      out: string,
      target: string,
      'js-only': flag,
      list: flag,
      help: flag,
    },
  }).values
}
export function recipe(name, adapter, args) {
  const input = args.input ? readJSON(args.input) : {}
  if (input.module && input.module !== name) throw Error('Wrong study for input')
  const preset = args.preset ?? input.preset ?? adapter.catalogs[name][0]
  if (!adapter.catalogs[name].includes(preset)) throw Error('Unknown preset. Use --list')
  const seed = Number(args.seed ?? input.seed ?? input.parameters?.seed ?? 42)
  const width = Number(args.size ?? 384)
  if (!Number.isInteger(width) || width < 64 || width > 1024) throw Error('Expected --size 64 to 1024')
  if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295)
    throw Error('Expected an unsigned 32-bit seed')
  const p = { ...adapter.params(name, preset), seed }
  const set = (k, v) => {
    if (
      !Object.hasOwn(p, k) ||
      k === 'seed' ||
      typeof v !== typeof p[k] ||
      (typeof v === 'number' && !Number.isFinite(v))
    )
      throw Error('Invalid control ' + k)
    p[k] = v
  }
  for (const [key, value] of Object.entries(input.parameters ?? {})) if (key !== 'seed') set(key, value)
  for (const pair of args.set ?? []) {
    const i = pair.indexOf('='),
      k = pair.slice(0, i),
      v = pair.slice(i + 1)
    if (i <= 0 || !v.trim()) throw Error('Expected --set key=value')
    set(
      k,
      typeof p[k] === 'number'
        ? Number(v)
        : typeof p[k] === 'boolean' && ['true', 'false'].includes(v)
          ? v === 'true'
          : v,
    )
  }
  return { module: name, preset, parameters: p, width }
}
function floats(bytes) {
  if (bytes.length % 4) throw Error('Invalid float array')
  return new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4)
}
function render(t, dir) {
  const spv = 'build/' + t.kernel + '.comp.spv'
  execFileSync('make', ['-s', 'build/kernel', spv], { cwd: here, stdio: 'inherit' })
  const result = spawnSync(
    join(here, 'build/kernel'),
    [
      join(here, spv),
      join(dir, 'input.bin'),
      t.length,
      t.scratch,
      ...t.passes.map((n) => Math.ceil(n / (t.local ?? 64))),
    ],
    { maxBuffer: 128 << 20 },
  )
  if (result.error) throw result.error
  if (result.status !== 0 || result.stdout.length !== 4 * t.length || result.stderr.length)
    throw Error(
      result.stderr.toString() || 'Unexpected Vulkan output ' + result.stdout.subarray(0, 300).toString(),
    )
  return floats(result.stdout)
}
export function metrics(a, b) {
  let diff = 0,
    sum = 0,
    maxAbs = 0
  for (let i = 0; i < a.length; i++) {
    const d = Math.abs(a[i] - b[i])
    diff += d * d
    sum += a[i] * a[i]
    maxAbs = Math.max(maxAbs, d)
  }
  if (!Number.isFinite(diff)) throw Error('Non-finite result')
  return { rmse: Math.sqrt(diff / a.length), maxAbs, relativeL2: sum ? Math.sqrt(diff / sum) : null }
}
function png(path, width, height, rgb) {
  const bytes = Buffer.from(new Uint8ClampedArray(rgb.map((v) => v * 255)))
  execFileSync('magick', ['-size', width + 'x' + height, '-depth', '8', 'rgb:-', path], { input: bytes })
}
function panels(out, w, filename, images) {
  const labels = images.flatMap(([label, file]) => ['-label', label, file])
  execFileSync(
    'magick',
    [
      'montage',
      '-background',
      '#fafaf7',
      '-fill',
      '#22382f',
      '-font',
      'DejaVu-Sans',
      '-pointsize',
      String(Math.max(9, Math.min(18, w / 12))),
      ...labels,
      '-tile',
      '3x1',
      '-geometry',
      '+4+8',
      filename,
    ],
    { cwd: out },
  )
}
function preview(t, adapter, values, dir, label) {
  const { width, kernel } = t
  let rgb = values,
    w = width,
    h = width
  if (kernel === 'lithos') rgb = values.subarray(0, 3 * width * width)
  if (kernel === 'hydros') rgb = adapter.waterPreview(values, width, t.stats.span)
  if (kernel === 'mundus') ({ rgb, w, h } = adapter.preview(values))
  if (kernel === 'acoustics') {
    const audio = adapter.monitor(t, values)
    writeFileSync(join(dir, label + '.wav'), audio.wav)
    rgb = audio.rgb
    w = audio.w
    h = audio.h
  }
  png(join(dir, label + '.png'), w, h, rgb)
  return { rgb, w, h }
}
async function main() {
  const [name] = process.argv.splice(2, 1)
  if (!name || name === '--list') return console.log(Object.keys(modules).join('\n'))
  if (name === '--help' || (process.argv.includes('--help') && name !== 'plantae'))
    return console.log(
      'node vulkan/compare.mjs STUDY [--list] [--preset NAME] [--input FILE] [--seed N] [--set key=value] [--size N] [--js-only | --target DIR] [--out DIR]',
    )
  if (!Object.hasOwn(modules, name)) throw Error('Unknown study. Use --list')
  if (name === 'plantae') return import('../plantae/vulkan/compare.mjs')
  const group = modules[name],
    adapter = await import('./' + group + '.mjs')
  const args = options()
  if (args.list) return console.log(adapter.catalogs[name].join('\n'))
  if (args.target && Object.keys(args).some((k) => !['target', 'out'].includes(k)))
    throw Error('A saved target fixes the recipe. Only --out can change.')
  const out = resolve(args.out ?? join(here, 'build', name))
  const dir = resolve(args.target ?? out)
  mkdirSync(out, { recursive: true })
  const target = join(dir, 'target.json'),
    reference = join(dir, 'reference.bin')
  let t, js
  if (args.target) {
    t = readJSON(target)
    js = floats(readFileSync(reference))
    if (
      !(t.version === 1 || (group === 'acoustics' && t.version === 2)) ||
      t.module !== name ||
      js.length !== t.length ||
      statSync(join(dir, 'input.bin')).size !== t.inputBytes ||
      !t.passes.every((n) => Number.isSafeInteger(n) && n >= 0) ||
      !Number.isSafeInteger(t.scratch) ||
      t.scratch < 1 ||
      t.kernel !== (['atlas', 'acoustics'].includes(group) ? group : name)
    )
      throw Error('Wrong target or version')
  } else {
    const r = recipe(name, adapter, args)
    const { data, values, meshRGB, ...meta } = adapter[group](name, r.preset, r.parameters, r.width)
    if (!data.every(Number.isFinite) || !values.every(Number.isFinite)) throw Error('Non-finite target')
    t = { version: 1, ...r, ...meta, inputBytes: data.byteLength, length: values.length }
    js = values
    writeFileSync(join(dir, 'input.bin'), data)
    writeFileSync(reference, js)
    if (meshRGB) writeFileSync(join(dir, 'mesh.bin'), meshRGB)
    saveJSON(target, t)
  }
  const { rgb: a, w, h } = preview(t, adapter, js, out, 'javascript')
  if (name === 'lithos') {
    const mesh = floats(readFileSync(join(dir, 'mesh.bin')))
    png(join(out, 'triangles.png'), w, h, mesh)
    png(
      join(out, 'fit-error.png'),
      w,
      h,
      mesh.map((v, i) => Math.abs(v - js[i]) * 4),
    )
    panels(out, w, 'fit.png', [
      ['Triangles', 'triangles.png'],
      ['Splats', 'javascript.png'],
      ['Fit error x4', 'fit-error.png'],
    ])
  }
  if (args['js-only']) return console.log('Saved', target)
  const gpu = render(t, dir)
  const errors = metrics(js, gpu)
  if (name === 'lithos') writeFileSync(join(out, 'vulkan.bin'), gpu)
  const { rgb: b } = preview(t, adapter, gpu, out, 'vulkan')
  png(
    join(out, 'difference.png'),
    w,
    h,
    a.map((v, i) => Math.abs(v - b[i]) * 32),
  )
  panels(out, w, 'comparison.png', [
    ['JavaScript', 'javascript.png'],
    ['Vulkan', 'vulkan.png'],
    ['Error x32', 'difference.png'],
  ])
  saveJSON(join(out, 'report.json'), { target: t, errors })
  console.log(name, t.preset, t.stats, errors, join(out, 'comparison.png'))
}
if (process.argv[1] === fileURLToPath(import.meta.url))
  main().catch((e) => {
    console.error(e.message)
    process.exitCode = 1
  })
