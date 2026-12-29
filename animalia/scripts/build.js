import { build } from 'esbuild'
import { buildLab } from '../../acoustics/build.js'
import { sources, presets } from '../src/sources.js'
await buildLab(build, 'animalia', sources, presets)
