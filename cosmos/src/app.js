import { compose, couplingDefaults, types } from './coupling.js'
import { bake, defaults } from './bezier.js'
import { sweepRenderer } from './sweep-renderer.js'
import { initKernels, showKernels, trace } from './kernel-ui.js'
import { initial } from './encounter.js'
import { frame, initPassage, showPassage, validatePassage } from './passage.js'
import { resolver } from './resolver.js'
import { stellar } from './stars.js'
import { viewer } from '../../atlas/viewer.js'
import { $ } from '../../atlas/ui.js'
import { catalog } from './model.js'
import { descriptions, galaxies } from './galaxy.js'

const sample = resolver()
const anatomy = {
  isGalaxy: (id) => galaxies.includes(id),
  extension: sweepRenderer,
  bake: (field, p) => (p?.kernel === 'classic' ? field : bake(p ? compose(field) : field)),
  prepare: compose,
  project(p) {
    sample.project(p)
    trace(p)
  },
  limits: {
    mix: [0, 1, 0.01],
    gradient: [-1, 1, 0.05],
    bend: [0, 2, 0.05],
    reach: [0.35, 1.8, 0.05],
    arms: [1, 7, 1],
    bulge: [0, 3, 0.05],
    formation: [0, 3, 0.05],
    dust: [0, 6, 0.05],
    warp: [0, 2, 0.05],
  },
  defaults: (id) => ({
    ...(id === 'pair' ? initial : {}),
    ...defaults,
    ...couplingDefaults,
    resolve: false,
    star: 0,
    group: 'open',
    slot: 0,
    path: '',
    arms: id === 'flocculent' ? 6 : 2,
    bulge: 1,
    formation: 1,
    dust: 1,
    warp: 0.35,
    layer: '',
  }),
  validate: (p) => {
    if (p.id === 'pair') validatePassage(p)
    if (!types.includes(p.coupling)) throw Error()
    if (!['bezier', 'trace', 'classic'].includes(p.kernel)) throw Error()
    if (
      !Number.isInteger(p.star) ||
      p.star < 0 ||
      p.star > 255 ||
      typeof p.resolve !== 'boolean' ||
      !stellar.includes(p.group) ||
      !Number.isInteger(p.slot) ||
      p.slot < 0 ||
      p.slot > 31 ||
      typeof p.path !== 'string' ||
      !/^[0-7]{0,3}$/.test(p.path)
    )
      throw Error()
    if (
      !Number.isInteger(p.arms) ||
      typeof p.layer !== 'string' ||
      (p.layer && !Object.hasOwn(descriptions, p.layer))
    )
      throw Error()
  },
  init(control, settings, refresh, redraw, regenerate) {
    initPassage(settings, regenerate)
    initKernels(control, settings, regenerate)
    for (const [k, title] of Object.entries({
      arms: 'Arm count',
      bulge: 'Bulge light',
      formation: 'Young population',
      dust: 'Dust extinction',
      warp: 'Disk warp',
    }))
      control('popControls', k, title)
    $('layer').onchange = () => {
      settings().layer = $('layer').value
      refresh()
    }
    $('edge').onclick = () => {
      settings().pitch = 0
      redraw()
    }
    $('face').onclick = () => {
      settings().pitch = Math.PI / 2
      redraw()
    }
  },
  filter(field, p) {
    showPassage(field, p)
    sample.bind(field, p)
    const rows = field.populations
    $('parts').hidden = $('edge').hidden = $('face').hidden = !rows
    if (!rows) return showKernels(field, p)
    const part = rows.find((x) => x.key === p.layer)
    $('layer').replaceChildren(new Option('Whole galaxy', ''), ...rows.map((x) => new Option(x.label, x.key)))
    $('layer').value = p.layer = part?.key ?? ''
    $('partNote').textContent = part
      ? part.description
      : 'Separate the light of stars and gas from the dust that obscures them.'
    for (const [k, v] of Object.entries({
      arms: ['pair', 'spiral', 'barred', 'flocculent'].includes(p.id),
      bulge: p.id !== 'irregular',
      formation: rows.some((x) => x.key === 'arms'),
      dust: rows.some((x) => x.key === 'dust') && !p.layer,
      warp: !['irregular', 'elliptical'].includes(p.id),
    })) {
      $(k).parentElement.style.display = v ? 'block' : 'none'
    }
    return showKernels(field, p, part)
  },
}
viewer('cosmos', catalog, frame, anatomy)
