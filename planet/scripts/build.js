import { zlibSync } from 'three/addons/libs/fflate.module.js'
import { labPreset } from '../src/catalogue.js'
import { worlds, experiment } from '../src/model.js'
import { render } from '../src/render.js'
import { embedShell } from '../../embed.mjs'
import { build } from 'esbuild'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
const read = (f) => readFile(f, 'utf8')
const license = (await read('node_modules/three/LICENSE')).replace(
  'Copyright ©',
  'Copyright (c) 2023 Arjun Barrett (fflate)\nCopyright ©',
)
await mkdir('dist', { recursive: true })

async function standalone(page, entry, name) {
  const js = await build({
    entryPoints: [entry],
    nodePaths: [process.cwd() + '/node_modules'],
    write: false,
    minify: true,
    bundle: true,
    legalComments: 'none',
  })
  const html = page
    .replace(/[ \t]*<script type="importmap">.*?<\/script>/s, '')
    .replace(
      '<script type="module" src="' + entry + '"></script>',
      () => '<script>' + js.outputFiles[0].text + '</script>',
    )
  await writeFile('dist/' + name + '.html', html + '\n<!--\n' + license + '-->')
}
// Avoid building eighteen simulations on the main thread just for the strip.
const icons = Object.keys(worlds).map((name) => {
  const p = labPreset(name)
  const frame = experiment(p).frame()[1]
  const rgba = render(frame.field, 80, p.longitude, 'cloud', p.latitude)
  return Buffer.from(zlibSync(new Uint8Array(rgba.buffer))).toString('base64')
})
const css = await read('style.css')
const page = (await embedShell(await read('index.html')))
  .replace('<div id="worlds"', '<div data-icons="' + icons.join(' ') + '" id="worlds"')
  .replace('<link rel="stylesheet" href="style.css">', () => '<style>' + css + '</style>')

const review = (await read('tiles.html')).replace(
  '<link rel="stylesheet" href="tiles.css">',
  '<style>' + (await read('tiles.css')) + '</style>',
)
await standalone(review, 'src/review-start.js', 'tiles')
// Embed the inspector markup so the entire lab also opens from a file URL.
const template = review.match(/<style>.*?<\/style>/s)[0] + review.match(/<main>.*?<\/main>/s)[0]
await standalone(
  page.replace(
    '<template id="reviewTemplate"></template>',
    () => '<template id="reviewTemplate">' + template + '</template>',
  ),
  'src/app.js',
  'planet',
)
