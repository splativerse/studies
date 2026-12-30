import { materialWorker } from '../materials/build.mjs'
import { createRequire } from 'node:module'
import { basename } from 'node:path'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { embedShell } from '../embed.mjs'
const { build } = createRequire(process.cwd() + '/package.json')('esbuild')
const id = basename(process.cwd())
const worker =
  id === 'orbis'
    ? (await build({ entryPoints: ['src/worker.js'], bundle: true, write: false, minify: true }))
        .outputFiles[0].text
    : ''
const bundle = await build({
  define: { ...(id === 'botanist' ? await materialWorker(build) : {}), WORKER: JSON.stringify(worker) },
  entryPoints: ['src/app.js'],
  nodePaths: id === 'botanist' ? [process.cwd() + '/../plantae/node_modules'] : [],
  bundle: true,
  write: false,
  minify: true,
})
const read = (path) => readFile(path, 'utf8')
const html = await embedShell(await read('index.html'))
const page = html
  .replace('/* STYLE */', await read('../atlas/style.css'))
  .replace('/* APP */', () => bundle.outputFiles[0].text)
await mkdir('dist', { recursive: true })
await writeFile('dist/' + id + '.html', page)
