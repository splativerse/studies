import { build } from 'esbuild'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
const read = (f) => readFile(f, 'utf8')
const js = await build({
  entryPoints: ['src/app.js'],
  write: false,
  minify: true,
  bundle: true,
  legalComments: 'none',
})
const css = await read('style.css')
const theme = await read('../theme.js')
const themeCSS = await read('../theme.css')
const page = (await read('index.html'))
  .replace('<script src="../theme.js"></script>', () => '<script>' + theme + '</script>')
  .replace('<link rel="stylesheet" href="../theme.css">', () => '<style>' + themeCSS + '</style>')
  .replace(/<script type="importmap">.*?<\/script>/, '')
  .replace('<link rel="stylesheet" href="style.css">', () => '<style>' + css + '</style>')
  .replace(
    '<script type="module" src="src/app.js"></script>',
    () => '<script>' + js.outputFiles[0].text + '</script>',
  )
await mkdir('dist', { recursive: true })
await writeFile(
  'dist/atmos.html',
  page +
    '\n<!--\n' +
    (await read('node_modules/three/LICENSE')).replace(
      'Copyright ©',
      'Copyright (c) 2023 Arjun Barrett (fflate)\nCopyright ©',
    ) +
    '-->',
)
