#!/usr/bin/env node
import { display } from './kitty.mjs'
import { json as readJSON } from 'node:stream/consumers'
import { command, showList, log } from './terminal.mjs'
import { configure } from './config.mjs'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { modules, controls } from './modules.mjs'
import { options, sample } from './ground.mjs'

async function main(name, v, tokens) {
  const mod = modules[name]
  const input = v.config ?? v.input
  const inline = v.kitty === true ? 'preview' : v.kitty
  const capture = !!v.preview || inline === 'preview'
  const columns = v.columns === undefined ? undefined : Number(v.columns)
  if (columns !== undefined && (!inline || !Number.isInteger(columns) || columns < 1 || columns > 1000))
    throw Error('--columns requires --kitty and a width from 1 to 1000')
  if ([v.list, inline, v.json === '-', v.saveConfig === '-'].filter(Boolean).length > 1)
    throw Error('Choose one output for stdout. Save the others to files.')
  const source =
    input === '-'
      ? await readJSON(process.stdin)
      : input
        ? JSON.parse(await readFile(input, 'utf8'))
        : undefined
  const { config, events, edits, texture, maps, files } = configure(name, v, tokens, source)
  const { state, seed, preset, view: panel } = config
  if (inline && inline !== 'preview' && !maps.some(([k]) => k === inline)) maps.push([inline, null])
  const wantMaterial = v.pbr || maps.length || texture.length
  if (wantMaterial && !mod.ground) throw Error('PBR is available in plantae, lithos and botanist')
  if (!v.saveConfig && !v.list && !v.json && !files.length && !capture && !v.pbr && !maps.length)
    throw Error('Choose an output or --list')
  const list = mod.sample ? options(name) : {}
  if (
    mod.sample &&
    v.list &&
    !preset &&
    !wantMaterial &&
    !v.json &&
    !files.length &&
    !capture &&
    !v.saveConfig &&
    !input &&
    !events.length
  )
    return showList(name, list, v.format)
  const data = mod.sample ? sample(name, preset, seed, edits, state) : state
  const { chromium } = await import('playwright-core').catch(() => {
    throw Error('Run npm ci --prefix cli first')
  })
  const executablePath =
    process.env.STUDY_CHROMIUM ||
    [
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
      '/usr/bin/google-chrome',
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    ].find((p) => existsSync(p))
  const browser = await chromium.launch({
    executablePath,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  })
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1140 }, colorScheme: 'light' })
    page.setDefaultTimeout(60000)
    let failure
    page.on('pageerror', (e) => (failure = e))
    page.on('console', (m) => {
      if (m.type() === 'error' && m.text().includes('Shader Error')) failure = Error(m.text().slice(0, 600))
    })
    page.on('dialog', async (d) => {
      failure = Error(d.message())
      await d.dismiss()
    })
    const check = () => {
      if (failure) throw failure
    }
    const run = async (arg) => {
      const result = await page.evaluate(controls, arg)
      check()
      return result
    }
    const set = ([key, value]) => run({ key, value })
    const press = (key, scope) => run({ key, button: true, scope })
    const file = async (path, write) => {
      await mkdir(dirname(path), { recursive: true })
      await write()
      console.error(log.green('Saved'), log.bold(path))
    }
    const download = async (key, path) => {
      const pending = page.waitForEvent('download')
      pending.catch(() => {})
      await press(key)
      const result = await pending
      if (path) await file(path, () => result.saveAs(path))
      return result
    }
    await page.goto(new URL('../' + name + '/dist/' + name + '.html', import.meta.url).href)
    check()
    if (data) {
      await page.locator('#file').setInputFiles({
        name: 'sample.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(data)),
      })
      await page.waitForFunction(() => !document.querySelector('#file').value)
      check()
    }
    if (!mod.sample) {
      if (preset) {
        if (mod.select) await set([mod.select, preset])
        else await press(preset, mod.buttons)
      }
      if (seed !== undefined) await set(['seed', String(seed)])
    }
    for (const { name: key, value } of events) {
      if (key === 'press') await press(value)
      else if (!mod.sample) {
        const i = value.indexOf('=')
        await set([value.slice(0, i), value.slice(i + 1)])
      }
    }
    if (name === 'sonus' || name === 'animalia') {
      await page.waitForFunction(
        () =>
          !document.getElementById('save').disabled ||
          document.getElementById('status').textContent.includes('failed'),
      )
      if (await page.locator('#save').isDisabled()) throw Error('Audio render failed')
    }
    if (v.json) {
      const native = await download(mod.sample ? 'json' : 'save', v.json === '-' ? null : v.json)
      if (v.json === '-') console.log(await readFile(await native.path(), 'utf8'))
    }
    for (const [id, path] of files) if (!id.startsWith('p-')) await download(id, path)
    const materials =
      mod.ground && (wantMaterial || (capture && !panel) || files.some(([k]) => k.startsWith('p-')))
    if (materials) {
      await press(mod.sample ? 'sampleTextures' : 'textures')
      const ready = async () => {
        await page.waitForFunction(
          () =>
            !document.querySelector('#p-zip').disabled ||
            document.querySelector('#p-status').textContent.includes('failed'),
        )
        check()
        if (await page.locator('#p-zip').isDisabled()) throw Error('Material generation failed')
      }
      await ready()
      // Batch material changes before paying for a fresh 3D render.
      if (texture.length && (await page.locator('#p-scene').isVisible()))
        await page.click('[data-map="albedo"]')
      for (const [key, value] of texture) {
        if (key === 'world') {
          if (!['true', 'false'].includes(value)) throw Error('world expects true or false')
          if ((await page.getAttribute('#p-world', 'aria-pressed')) !== value) await press('p-world')
        } else {
          const id = 'p-' + (key === 'material' ? 'kind' : key)
          if (
            !(await page.locator('#pbr').evaluate((el, id) => el.contains(document.getElementById(id)), id))
          )
            throw Error('Unavailable material control ' + key)
          await set([id, value])
        }
        await ready()
      }
      if (v.pbr) await download('p-zip', v.pbr)
      for (const [id, path] of files) if (id.startsWith('p-')) await download(id, path)
      for (const [channel, path] of maps) {
        if (!['albedo', 'height', 'roughness', 'ao', 'normal'].includes(channel))
          throw Error('Unknown map ' + channel)
        await page.click('[data-map="' + channel + '"]')
        const png = await download('p-png', path)
        if (inline === channel) await display(await readFile(await png.path()), columns)
      }
      if (capture && !panel) {
        if (await page.locator('#p-arrange').isHidden())
          throw Error('Choose a ground material for a 3D sample, or --view p-view for a swatch')
        if (await page.locator('#p-scene').isHidden()) await press('p-arrange')
        await page.addStyleTag({
          content:
            '#pbr #p-scene{width:768px;height:768px} #pbr{width:1160px} #pbr .p-grid{grid-template-columns:768px 1fr}',
        })
      }
    }
    if (v.list) {
      const info = await run({ scope: materials ? 'pbr' : undefined })
      if (mod.buttons) list.presets = (await run({ scope: mod.buttons })).buttons
      if (mod.select) list.presets = info.controls[mod.select].options
      showList(name, { ...list, ...info }, v.format)
    }
    if (capture) {
      let id = panel || mod.view
      if (name === 'atmos' && !panel && (await page.locator('#stage').isHidden())) {
        if (await page.locator('#plan').isVisible()) id = 'plan'
        else await press('inspect')
      }
      if (!/^[a-zA-Z][\w-]*$/.test(id)) throw Error('Expected a view ID')
      const view = page.locator('#' + id)
      await view.waitFor({ state: 'visible', timeout: 10000 })
      await view.scrollIntoViewIfNeeded()
      await page.evaluate(
        () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))),
      )
      check()
      const png = await view.screenshot({ type: 'png', animations: 'disabled' })
      if (v.preview) await file(v.preview, () => writeFile(v.preview, png))
      if (inline === 'preview') await display(png, columns)
    }
    check()
    if (v.saveConfig === '-') console.log(JSON.stringify(config, null, 2))
    else if (v.saveConfig)
      await file(v.saveConfig, () => writeFile(v.saveConfig, JSON.stringify(config, null, 2) + '\n'))
  } finally {
    await browser.close()
  }
}
const cli = command(main)
if (process.argv.length === 2) cli.outputHelp()
else
  cli.parseAsync().catch((e) => {
    console.error(log.red('Error'), e.message.replace(/^page.evaluate: Error: /, '').split('\n')[0])
    console.error(log.dim('Run study ' + process.argv[2] + ' --help or --list for options.'))
    process.exitCode = 1
  })
