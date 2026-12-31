// Local, offline visual comparison. Pass --js-only while designing the plant,
// then --target DIR to hold that render and recipe fixed across shader edits.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { browserPath } from '../../cli/setup.mjs'
import { studies } from '../src/model.js'
import { argumentsForStudy, recipe, render } from './study.mjs'

const here = fileURLToPath(new URL('.', import.meta.url))
const { chromium } = createRequire(new URL('../../cli/package.json', import.meta.url))('playwright-core')
const pngData = (file) => 'data:image/png;base64,' + readFileSync(file, 'base64')
const writePNG = (path, url) => writeFileSync(path, Buffer.from(url.split(',')[1], 'base64'))
const writeJSON = (path, data) => writeFileSync(path, JSON.stringify(data, null, 2) + '\n')

async function comparePixels({ js, vk, label, width, scale }) {
  const images = await Promise.all(
    [js, vk].map(async (src) => {
      const im = new Image()
      im.src = src
      await im.decode()
      if (im.width !== width || im.height !== width) throw Error('Image dimensions differ from the target')
      return im
    }),
  )
  const canvas = document.createElement('canvas')
  const n = Math.max(320, width)
  canvas.width = n * 3
  canvas.height = n + 106
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fafaf7'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  const mask = document.createElement('canvas')
  mask.width = mask.height = width
  const m = mask.getContext('2d', { willReadFrequently: true })
  const [a, b] = images.map((image, i) => {
    ctx.drawImage(image, i * n, 62, n, n)
    m.drawImage(image, 0, 0)
    return m.getImageData(0, 0, width, width).data
  })
  const diff = m.createImageData(width, width)
  let both = 0,
    onlyJS = 0,
    onlyVK = 0
  // A common pale background lets us compare coverage independently of
  // shading. A small tolerance ignores rounding in sRGB conversion.
  const covered = (d, i) => Math.abs(d[i] - 242) + Math.abs(d[i + 1] - 241) + Math.abs(d[i + 2] - 234) > 18
  const colors = [
    [242, 241, 234, 255],
    [202, 77, 20, 255],
    [0, 120, 192, 255],
    [45, 54, 48, 255],
  ]
  for (let i = 0; i < a.length; i += 4) {
    const code = Number(covered(a, i)) + 2 * Number(covered(b, i))
    if (code === 3) both++
    if (code === 1) onlyJS++
    if (code === 2) onlyVK++
    diff.data.set(colors[code], i)
  }
  if (!both && !onlyJS) throw Error('Empty JavaScript reference')
  if (!both && !onlyVK) throw Error('Empty shader render')
  m.putImageData(diff, 0, 0)
  ctx.drawImage(mask, 2 * n, 62, n, n)
  ctx.fillStyle = '#263d32'
  ctx.font = 'bold 20px system-ui'
  for (const [i, title] of ['JavaScript target', 'Vulkan', 'Silhouette overlap'].entries())
    ctx.fillText(title, 18 + i * n, 39)
  ctx.font = '15px system-ui'
  ctx.fillText(label, 18, n + 89, n - 32)
  ctx.fillText(scale.toPrecision(4) + ' m across each view', n + 18, n + 89)
  ctx.fillStyle = '#ae400d'
  ctx.fillText('JS only', 2 * n + 18, n + 89)
  ctx.fillStyle = '#006cae'
  ctx.fillText('Vulkan only', 2 * n + 94, n + 89)
  const iou = both / (both + onlyJS + onlyVK)
  ctx.fillStyle = '#263d32'
  ctx.fillText((100 * iou).toFixed(1) + '% shared', 2 * n + 202, n + 89)
  return { png: canvas.toDataURL(), pixels: { both, onlyJS, onlyVK, iou } }
}

async function main() {
  const args = argumentsForStudy({
    out: { type: 'string' },
    target: { type: 'string' },
    'js-only': { type: 'boolean' },
  })
  if (args.list) return console.log(Object.keys(studies).join('\n'))
  if (args.help)
    return console.log(`node compare.mjs --preset "Prairie grass" --seed 42 --set wetness=45 --out build/grass
--input specimen.json   --size 512   --azimuth 23   --elevation 17   --scale METRES
--js-only saves the JS target. --target DIR reuses it with a fresh shader build.`)
  if (args.preview || args.regrow)
    throw Error('Use --out DIR for comparisons. Use study.mjs for --preview and --regrow.')
  if (args.target && Object.keys(args).some((k) => !['target', 'out', 'repeat'].includes(k)))
    throw Error('A saved target fixes the recipe and camera. Only --out and --repeat can be changed.')
  const out = resolve(args.out ?? join(here, 'build/compare'))
  const target = resolve(args.target ?? out)
  mkdirSync(out, { recursive: true })
  const browser = await chromium.launch({
    executablePath: await browserPath(chromium),
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  })
  try {
    const page = await browser.newPage()
    const json = join(target, 'target.json')
    const js = join(target, 'javascript.png')
    let ref
    if (!args.target) {
      const { seed, p, s } = recipe(args)
      const size = Number(args.size ?? 512),
        scale = Number(args.scale ?? 0)
      const azimuth = Number(args.azimuth ?? 23)
      const elevation = Number(args.elevation ?? (p.extension === 'Rock outcrop' ? 48 : 17))
      if (
        !Number.isInteger(size) ||
        size < 64 ||
        size > 2048 ||
        ![scale, azimuth, elevation].every(Number.isFinite) ||
        scale < 0 ||
        scale > 10000 ||
        Math.abs(azimuth) > 360 ||
        Math.abs(elevation) > 90
      )
        throw Error('Invalid view')
      const { outputFiles } = await build({
        entryPoints: [join(here, 'reference.js')],
        bundle: true,
        write: false,
      })
      await page.addScriptTag({ content: outputFiles[0].text })
      const drops = !args['hide-drops'],
        host = !args['hide-host']
      const { png, stats, camera } = await page.evaluate((opts) => window.reference(opts), {
        seed,
        p,
        s,
        size,
        scale,
        azimuth,
        elevation,
        drops,
        host,
      })
      const name = args.preset ?? (args.input ? 'Specimen' : 'Growth forms')
      ref = { version: 1, seed, parameters: p, settings: s, name, camera, drops, host, stats }
      writePNG(js, png)
      writeJSON(json, ref)
      console.log('JavaScript target', js)
      if (args['js-only']) return
    } else {
      ref = JSON.parse(readFileSync(json, 'utf8'))
    }
    execFileSync('make', ['-s', 'all'], { cwd: here, stdio: 'inherit' })
    const vk = join(out, 'vulkan.png')
    const { size, scale, azimuth, elevation, center } = ref.camera
    const result = render({
      input: json,
      preview: vk,
      size,
      scale,
      azimuth,
      elevation,
      center,
      'hide-drops': !ref.drops,
      'hide-host': !ref.host,
      repeat: args.repeat,
    })
    const { png, pixels } = await page.evaluate(comparePixels, {
      js: pngData(js),
      vk: pngData(vk),
      label: ref.name + '  ·  Seed ' + ref.seed,
      width: size,
      scale,
    })
    const path = join(out, 'comparison.png')
    writePNG(path, png)
    const changes = {}
    for (const [key, value] of Object.entries(ref.stats)) {
      const delta = result[key] - value
      changes[key] = { javascript: value, vulkan: result[key], delta }
    }
    writeJSON(join(out, 'report.json'), { target: ref, vulkan: result, changes, pixels })
    console.table(changes)
    console.log('Silhouette overlap', (100 * pixels.iou).toFixed(2) + '%', path)
  } finally {
    await browser.close()
  }
}
main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
