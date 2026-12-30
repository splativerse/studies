import { appendFile, readFile, writeFile } from 'node:fs/promises'
import { profileFile } from './src/model.js'
await import('../atlas/build.mjs')
await writeFile('dist/climates.json', JSON.stringify(profileFile(), null, 2) + '\n')
const license =
  (await readFile('../plantae/node_modules/three/LICENSE', 'utf8')) +
  '\nfflate · Copyright (c) 2023 Arjun Barrett (same MIT license)'
await appendFile('dist/botanist.html', '\n<!--\n' + license + '-->\n')
