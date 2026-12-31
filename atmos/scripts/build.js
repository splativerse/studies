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
const css = await read('style.css')
const page = (await embedShell(await read('index.html'))).replace(
  '<link rel="stylesheet" href="style.css">',
  () => '<style>' + css + '</style>',
)
await standalone(page, 'src/app.js', 'atmos')
await standalone(await read('flow.html'), 'src/flow-view.js', 'flow')
