import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { embedShell } from '../embed.mjs'

export async function buildLab(build, id, sources, presets) {
  const read = (name) => readFile(name, 'utf8')
  const animal = id === 'animalia'
  const worker = (
    await build({
      stdin: {
        contents: `
    import {generate,sources} from './src/sources.js'
    import {renderer} from '../acoustics/render.js'
    const run=renderer(generate,sources)
    self.onmessage=({data:{p,revision}})=>{
      const result=run(p)
      const arrays=[...result.source,...result.listener,result.sourceMap.db,result.listenerMap.db]
      self.postMessage({result,revision},arrays.map(a=>a.buffer))
    }
  `,
        resolveDir: process.cwd(),
      },
      bundle: true,
      write: false,
      minify: true,
    })
  ).outputFiles[0].text
  const js = (
    await build({
      entryPoints: ['../acoustics/app.js'],
      bundle: true,
      minify: true,
      write: false,
      define: {
        PRESETS: JSON.stringify(presets),
        WORKER: JSON.stringify(worker),
        SOURCES: JSON.stringify(sources),
        STUDY: JSON.stringify(id),
      },
    })
  ).outputFiles[0].text
  const name = animal ? 'Animalia' : 'Sonus'
  const html = await embedShell(await read('../acoustics/page.html'))
  const replacements = {
    STUDY_NAME: name,
    STUDY_TAG: animal ? 'Bioacoustics' : 'Acoustic propagation',
    STUDY_ID: id,
    STUDY_TITLE: name + (animal ? ' · Call tracker' : ' · Propagation lab'),
    LAB_NAME: animal ? 'Call tracker' : 'Propagation lab',
    EVENT_NAME: animal ? 'Call log' : 'Emission log',
    '/* STYLE */': await read('../acoustics/style.css'),
    '/* APP */': js,
    '<!-- SPECIFIC -->': await read('src/notes.html'),
    '<!-- LICENSE -->': await read('NATURE-SOUNDS-LICENSE.txt'),
  }
  let page = html
  for (const [key, value] of Object.entries(replacements)) page = page.replaceAll(key, () => value)
  await mkdir('dist', { recursive: true })
  await writeFile('dist/' + id + '.html', page)
}
