import { materialWorker } from '../../materials/build.mjs'
import { embedShell } from '../../embed.mjs'
import { build } from 'esbuild'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
const read = (f) => readFile(f, 'utf8')
const js = await build({
  entryPoints: ['src/app.js'],
  nodePaths: [process.cwd() + '/node_modules'],
  define: await materialWorker(build),
  write: false,
  minify: true,
  bundle: true,
  legalComments: 'none',
})
const css = await read('style.css')
const page = (await embedShell(await read('index.html')))
  .replace(/<script type="importmap">.*?<\/script>/, '')
  .replace('<link rel="stylesheet" href="style.css">', () => '<style>' + css + '</style>')
  .replace(
    '<script type="module" src="src/app.js"></script>',
    () => '<script>' + js.outputFiles[0].text + '</script>',
  )
await mkdir('dist', { recursive: true })
await writeFile(
  'dist/lithos.html',
  page +
    '\n<!--\n' +
    (await read('node_modules/three/LICENSE')) +
    '\nfflate · Copyright (c) 2023 Arjun Barrett (same MIT license)\n-->',
)
