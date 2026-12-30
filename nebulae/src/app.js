import { kernelView } from '../../atlas/kernel-ui.js'
import { observer, observerDefaults, validateObserver } from './observer.js'
import { viewer } from '../../atlas/viewer.js'
import { catalog, generate } from './model.js'
const z = location.hash === '#zodiacal'
if (z) document.getElementById('zodi').open = true
viewer('nebulae', catalog, generate, kernelView, {
  defaults: observerDefaults,
  validate: validateObserver,
  show: observer(),
  panels: ['columnProbe', 'zodi'].map((id) => document.getElementById(id)),
  initial: z ? 'belt' : undefined,
})
if (z) requestAnimationFrame(() => document.getElementById('zodi').scrollIntoView({ block: 'center' }))
