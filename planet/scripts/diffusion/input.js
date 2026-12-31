import { readFileSync } from 'node:fs'
import { preset } from '../../src/model.js'
import { scenario } from './scenario.js'

// Preserve the original positional geology argument for the reference cases.
export function input(arg = 'orbis') {
  if (['orbis', 'plates', 'volcanic'].includes(arg))
    return { params: { ...preset('Snow line'), geology: arg } }
  return scenario(JSON.parse(readFileSync(arg, 'utf8')))
}
