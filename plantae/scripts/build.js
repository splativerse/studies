import { embedShell } from '../../embed.mjs'
import { build } from 'esbuild'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
const read = (path) => readFile(path, 'utf8')
const result = await build({
  entryPoints: ['src/app.js'],
  bundle: true,
  minify: true,
  write: false,
  legalComments: 'none',
})
const css = await read('style.css')
const output = (await embedShell(await read('index.html')))
  .replace(/<script type="importmap">[\s\S]*?<\/script>/, '')
  .replace('<link rel="stylesheet" href="style.css">', () => '<style>' + css + '</style>')
  .replace(
    '<script type="module" src="src/app.js"></script>',
    () => '<script>' + result.outputFiles[0].text + '</script>',
  )
await mkdir('dist', { recursive: true })
await writeFile(
  'dist/plantae.html',
  output + '\n<!--\n' + (await read('node_modules/three/LICENSE')) + '-->\n',
)
