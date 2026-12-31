import test from 'node:test'
import assert from 'node:assert/strict'
import { sample, options } from './ground.mjs'
import { modules } from './modules.mjs'
import { existsSync } from 'node:fs'
import { restore } from '../lithos/src/atlas.js'

test('all CLI modules point at a standalone study', () => {
  assert.equal(Object.keys(modules).length, 11)
  for (const name of Object.keys(modules))
    assert.ok(existsSync(new URL('../' + name + '/dist/' + name + '.html', import.meta.url)))
})
test('model defaults, named presets and field compositions validate and replay', () => {
  for (const name of ['plantae', 'lithos']) {
    const { presets, fields } = options(name)
    for (const p of [...presets, ...fields]) {
      const data = sample(name, p, 0, [])
      if (name === 'lithos') assert.deepEqual(restore(data).base, data.params)
      assert.deepEqual(sample(name, null, undefined, [], JSON.parse(JSON.stringify(data))), data)
    }
  }
})
test('valid options propagate to the generated sample and invalid inputs fail', () => {
  const p = sample('plantae', 'Open pine', 4294967295, [
    ['mode', 'Stand'],
    ['age', '82'],
    ['shelter', 'false'],
  ])
  assert.equal(p.settings.shelter, false)
  assert.equal(p.settings.mode, 'Stand')
  assert.equal(p.parameters.age, 82)
  const rock = sample('lithos', 'Sandstone slabs', 61, [
    ['large', '12'],
    ['roundness', '20'],
  ])
  assert.equal(rock.large, 12)
  assert.equal(rock.params.roundness, 20)
  for (const pair of [
    ['material', 'Imaginary'],
    ['large', '-2'],
    ['cleavage', '102'],
    ['unrecognized', '0'],
  ])
    assert.throws(() => sample('lithos', 'Sandstone flakes', 61, [pair]))
})

import { configure } from './config.mjs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

test('configuration round trips study settings, material settings and command line overrides', () => {
  const source = {
    module: 'lithos',
    preset: 'Sandstone slabs',
    parameters: { roundness: 5 },
    seed: 42,
    scale: false,
    texture: { octaves: 3, lacunarity: 1.8 },
  }
  const { config } = configure(
    'lithos',
    { config: 'preset.json', seed: '0', texture: ['octaves=6'] },
    [{ name: 'set', value: 'roundness=9' }],
    source,
  )
  assert.equal(config.seed, 0)
  assert.equal(config.scale, false)
  assert.equal(config.parameters.roundness, 9)
  assert.deepEqual(config.texture, { octaves: 6, lacunarity: 1.8 })
  const read = configure('lithos', { input: 'config.json' }, [], JSON.parse(JSON.stringify(config)))
  assert.deepEqual(config, read.config)
  assert.throws(() => configure('astra', {}, [], source))
  assert.throws(() => configure('lithos', {}, [], { ...source, preview: 'ignored.png' }))
  assert.throws(() => configure('lithos', {}, [], { ...source, parameters: { roundness: [] } }))
})
test('flat parameter JSON, native states and ordered actions remain distinct', () => {
  const flat = configure('plantae', { config: 'raw.json' }, [], { seed: 8, shelter: false, age: 37 })
  assert.deepEqual(flat.config.parameters, { shelter: false, age: 37 })
  const data = { tool: 'Lithos', version: 1, params: {}, seed: 5 }
  assert.deepEqual(configure('lithos', { input: 'native.json' }, [], data).config.state, data)
  const events = [
    { name: 'press', value: 'groupTab' },
    { name: 'set', value: 'medium=saturn' },
  ]
  const { config } = configure('atmos', {}, events)
  assert.deepEqual(configure('atmos', {}, [], config).events, events)
})
test('terminal help supports color, plain text, and separate module options while piped lists stay JSON', () => {
  const env = { ...process.env, FORCE_COLOR: '1' }
  delete env.NO_COLOR
  const run = (...args) =>
    execFileSync(process.execPath, [fileURLToPath(new URL('./study.mjs', import.meta.url)), ...args], {
      env,
      encoding: 'utf8',
    })
  const styled = run('lithos', '--help')
  assert.match(styled, /\x1b\[/)
  assert.match(styled, /--pbr/)
  assert.match(styled, /Sandstone ledges/)
  assert.doesNotMatch(run('sonus', '--no-color', '--help'), /\x1b\[|--pbr/)
  assert.ok(JSON.parse(run('plantae', '--list')).presets.includes('Open pine'))
})

import { kittyPackets } from './kitty.mjs'
import { readFileSync } from 'node:fs'

test('Kitty packets deliver the original PNG with one placement and a final chunk', () => {
  const png = readFileSync(new URL('../lithos/examples/sandstone.png', import.meta.url))
  const frames = [...kittyPackets(png, 48)]
  assert.ok(frames.length > 1)
  const data = frames.map((frame, i) => {
    const [metadata, payload] = frame.split(';')
    assert.equal(
      metadata,
      '\x1b_G' + (i ? '' : 'a=T,f=100,t=d,q=2,c=48,') + 'm=' + (i === frames.length - 1 ? 0 : 1),
    )
    assert.ok(payload.endsWith('\x1b\\'))
    assert.ok(payload.length <= 4098)
    return payload.slice(0, -2)
  })
  assert.deepEqual(Buffer.from(data.join(''), 'base64'), png)
})

import { mkdtempSync, copyFileSync, symlinkSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { distance, ruler } from '../scale.js'

test('guide uses the projected span and changes units from grains to the cosmic web', () => {
  assert.equal(distance(0.002, 'm'), '2 mm')
  assert.equal(distance(0.2, 'm'), '20 cm')
  assert.equal(distance(0.02, 'km'), '20 m')
  assert.equal(distance(2000, 'm'), '2 km')
  assert.equal(distance(1e6, 'km'), '1e6 km')
  assert.equal(distance(320, 'Mpc'), '320 Mpc ≈ 1.04 Gly')
  assert.equal(distance(1000, 'Mpc'), '1 Gpc ≈ 3.26 Gly')
  assert.equal(distance(1e9, 'Gpc'), '1e9 Gpc ≈ 3.26e9 Gly')
  assert.equal(ruler(1, 0), null)
  for (const width of [210, 768, 1560]) {
    for (const span of [0.000003, 0.004, 0.1, 3, 200000, 1e16]) {
      const guide = ruler(span, width)
      assert.ok(guide.width <= Math.min(width * 0.28, 135) + 1e-9)
      assert.ok(Math.abs(guide.width / width - guide.length / span) < 1e-10)
    }
  }
})

test('a clean CLI reports missing dependencies without reading piped input or writing to stdout', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'study setup '))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  for (const name of ['setup.mjs', 'package.json'])
    copyFileSync(new URL(name, import.meta.url), join(dir, name))
  const run = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      "import {ensurePackages} from './setup.mjs';await ensurePackages()",
      '--',
      '--input',
      '-',
    ],
    { cwd: dir, input: '{}', encoding: 'utf8' },
  )
  assert.notEqual(run.status, 0)
  assert.equal(run.stdout, '')
  assert.match(run.stderr, /commander, picocolors, playwright-core/)
  assert.match(run.stderr, /npm ci --prefix cli/)
  assert.doesNotMatch(run.stderr, /\[y\/N\]/)
  assert.equal(existsSync(join(dir, 'node_modules')), false)
})

test('browser detection respects overrides, local installs and the cache', async (t) => {
  const { browserPath } = await import('./setup.mjs')
  const value = process.env.STUDY_CHROMIUM
  t.after(() => {
    if (value === undefined) delete process.env.STUDY_CHROMIUM
    else process.env.STUDY_CHROMIUM = value
  })
  const absent = { executablePath: () => '/nonexistent/study-browser' }
  process.env.STUDY_CHROMIUM = absent.executablePath()
  await assert.rejects(browserPath(absent, [process.execPath]), /STUDY_CHROMIUM/)
  delete process.env.STUDY_CHROMIUM
  assert.equal(await browserPath(absent, [process.execPath]), process.execPath)
  assert.equal(await browserPath({ executablePath: () => process.execPath }, []), process.execPath)
  if (!process.stdin.isTTY) await assert.rejects(browserPath(absent, []), /install chromium/)
})

test(
  'the Bash launcher follows a symlink from another working directory',
  { skip: process.platform === 'win32' },
  (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'study link '))
    t.after(() => rmSync(dir, { recursive: true, force: true }))
    symlinkSync(fileURLToPath(new URL('../study', import.meta.url)), join(dir, 'study'))
    const data = execFileSync('./study', ['plantae', '--list', '--no-install'], {
      cwd: dir,
      encoding: 'utf8',
    })
    assert.ok(JSON.parse(data).parameters.reproduction.includes('Seed heads'))
  },
)
