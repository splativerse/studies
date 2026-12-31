#!/usr/bin/env node
import { parseArgs } from 'node:util'
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { defaults, fields, pigments, spectra, studies, validate } from '../src/model.js'
import { foliage } from '../src/foliage.js'

const entries = Object.entries(foliage)
const modes = ['Solo', 'Stand', 'Mixed']
const settings = { mode: 'Solo', grassDensity: 100, shelter: true, years: 0, decay: true, woodDecay: 1 }

export function recipe(args) {
  const data = args.input ? JSON.parse(readFileSync(args.input, 'utf8')) : {}
  if (data.module && data.module !== 'plantae') throw Error('Wrong study for input')
  const name = args.preset ?? data.preset ?? 'Growth forms'
  if (!Object.hasOwn(studies, name)) throw Error('Unknown preset ' + name)
  const seed = Number(args.seed ?? data.seed ?? 1729)
  const p = { ...defaults, ...studies[name][0] }
  const s = { ...settings }
  function set(key, value) {
    if (Object.hasOwn(fields, key)) p[key] = value
    else if (Object.hasOwn(settings, key)) s[key] = value
    else throw Error('Unknown control ' + key)
  }
  for (const [k, v] of Object.entries(data.parameters ?? {})) set(k, v)
  for (const [k, v] of Object.entries(data.settings ?? {})) set(k, v)
  for (const pair of args.set ?? []) {
    const i = pair.indexOf('=')
    if (i < 1 || i === pair.length - 1) throw Error('Expected --set key=value')
    const k = pair.slice(0, i),
      v = pair.slice(i + 1)
    set(k, fields[k]?.items || k === 'mode' ? v : v === 'true' || v === 'false' ? v === 'true' : Number(v))
  }
  validate(seed, p)
  if (
    !modes.includes(s.mode) ||
    typeof s.shelter !== 'boolean' ||
    typeof s.decay !== 'boolean' ||
    !Number.isInteger(s.years) ||
    s.years < 0 ||
    s.years > 100 ||
    !Number.isFinite(s.grassDensity) ||
    s.grassDensity < 0 ||
    s.grassDensity > 150 ||
    !Number.isFinite(s.woodDecay) ||
    s.woodDecay < 0 ||
    s.woodDecay > 1
  )
    throw Error('Invalid stand or detritus settings')
  return { seed, p, s, preset: name }
}

// No plant or mesh generator is imported. The shader consumes model inputs
// and the same species table as the browser, including the two palm profiles.
export function pack(args, { seed, p, s } = recipe(args)) {
  const index = (k) => fields[k].items.indexOf(p[k])
  const [response, hex] = pigments[p.pigment]
  const match = spectra[p.spectrum].reduce((sum, x, i) => sum + x * response[i], 0)
  const rgb = [16, 8, 0].map((shift) => {
    const x = ((hex >> shift) & 255) / 255
    return x < 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
  })
  const angle = Number(args.azimuth ?? 23)
  const elevation = Number(args.elevation ?? (index('extension') === 4 ? 48 : 17))
  const scale = Number(args.scale ?? 0)
  if (
    ![angle, elevation, scale].every(Number.isFinite) ||
    Math.abs(elevation) > 90 ||
    scale < 0 ||
    scale > 10000 ||
    Math.abs(angle) > 360
  )
    throw Error('Invalid camera')
  const block = new Float32Array(50 * 4)
  const words = new Uint32Array(block.buffer)
  words.set([seed, modes.indexOf(s.mode), s.shelter, s.years])
  words[44] = args.regrow ? 1 : 0
  if (args.center) {
    const [x, y] = args.center
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw Error('Invalid camera center')
    words[45] = 1
    block.set([x, y], 46)
  }
  block.set(
    [
      p.gravity,
      p.wetness,
      p.temp,
      index('soil'),
      p.pressure,
      p.oxygen,
      p.co2,
      p.light,
      p.stature,
      p.habit / 100,
      p.forks / 100,
      p.spread / 100,
      p.support / 100,
      p.blade / 100,
      p.storage / 100,
      index('foliage'),
      index('extension'),
      index('reproduction'),
      index('pigment'),
      p.age,
      p.tilt,
      p.latitude,
      p.orbit,
      p.deciduous / 100,
      index('lifecycle'),
      index('fate'),
      p.dieback / 100,
      p.retention / 100,
      s.grassDensity,
      s.decay,
      s.woodDecay,
      scale,
      angle,
      elevation,
      !args['hide-drops'],
      !args['hide-host'],
      ...rgb,
      match,
    ],
    4,
  )
  if (entries.length !== 19) throw Error('Update Vulkan profile table for the new foliage model')
  // Automatic has no physical profile. Store the withheld fractions so
  // existing zero-filled inputs allow full leaf and flower development.
  block.set([(100 - p.regrowth) / 100, (100 - p.bloom) / 100], 48)
  entries.forEach(([, row], i) => {
    if (!row) return
    const [cm, width, twig, branches, leaves, kind = 'broad'] = row
    block.set([cm / 100, width, twig, ['broad', 'needle', 'palmate', 'fan'].indexOf(kind)], 48 + i * 4)
    words.set([branches, leaves], 124 + i * 4)
  })
  return Buffer.from(block.buffer)
}

export function render(args) {
  const input = pack(args)
  const width = Number(args.size ?? 768)
  const repeat = Number(args.repeat ?? 1)
  if (
    !Number.isInteger(width) ||
    width < 64 ||
    width > 2048 ||
    !Number.isInteger(repeat) ||
    repeat < 1 ||
    repeat > 100
  )
    throw Error('Invalid size or repeat count')
  const bin = fileURLToPath(new URL('build/render', import.meta.url))
  const result = spawnSync(bin, [resolve(args.preview ?? 'plant.png'), width, repeat], {
    input,
    encoding: 'utf8',
  })
  if (result.error) throw result.error
  if (result.status !== 0 || result.stderr)
    throw Error(result.stderr || 'Vulkan process failed ' + result.signal)
  try {
    return JSON.parse(result.stdout)
  } catch {
    throw Error(result.stdout)
  }
}

export function argumentsForStudy(extra = {}) {
  const options = Object.fromEntries(
    ['preset', 'seed', 'input', 'preview', 'size', 'scale', 'azimuth', 'elevation', 'repeat'].map((k) => [
      k,
      { type: 'string' },
    ]),
  )
  for (const k of ['list', 'help', 'hide-drops', 'hide-host', 'regrow']) options[k] = { type: 'boolean' }
  options.set = { type: 'string', multiple: true }
  return parseArgs({ options: { ...options, ...extra } }).values
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const values = argumentsForStudy()
    if (values.list) console.log(Object.keys(studies).join('\n'))
    else if (values.help)
      console.log(`node study.mjs --preset "Open pine" --seed 42 --set age=50 --preview pine.png
--list   --input specimen.json   --set mode=Mixed   --size 768   --scale METRES
--azimuth DEGREES   --elevation DEGREES   --hide-drops   --hide-host   --repeat 10   --regrow`)
    else console.log(JSON.stringify(render(values), null, 2))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
