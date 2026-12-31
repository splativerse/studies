// Ranges are illustrative priors. The renderer reads only resolved knobs.
import { random } from '../../atlas/paint.js'
import { landformDefaults } from './landforms.js'

export const surfaceFamilies = {
  mixed: 'Mixed geology',
  cratered: 'Cratered highlands',
  dust: 'Dust plains',
  volcanic: 'Volcanic renewal',
  ice: 'Fractured ice',
}
const ranges = {
  cratered: {
    impactDensity: [170, 500],
    craterletsPct: [150, 500],
    deepBasinPct: [45, 100],
    basaltPct: [30, 100],
    upliftPct: [10, 50],
    superUpliftPct: [0, 55],
    wearPct: [8, 48],
  },
  dust: {
    impactDensity: [70, 300],
    craterletsPct: [40, 230],
    deepBasinPct: [15, 80],
    craterFillPct: [55, 100],
    wearPct: [30, 95],
    basinPct: [0, 60],
    upliftPct: [0, 50],
  },
  volcanic: {
    impactDensity: [0, 18],
    craterletsPct: [0, 12],
    provincePct: [10, 100],
    shieldPct: [5, 90],
    ventVariety: [55, 100],
    resurfacePct: [60, 100],
    deepBasinPct: [20, 85],
    basaltPct: [50, 100],
    wearPct: [0, 40],
  },
  ice: {
    impactDensity: [0, 10],
    craterletsPct: [0, 8],
    shellPct: [78, 100],
    fracturePct: [50, 100],
    deepBasinPct: [0, 50],
    wearPct: [15, 75],
  },
}
export function varySurface(p, featureSeed) {
  const family = p.surfaceFamily ?? 'mixed'
  if (!Object.hasOwn(surfaceFamilies, family)) throw Error('Invalid surface family')
  const next = { ...p, ...landformDefaults, featureSeed }
  const draw = random(featureSeed ^ 0x478ba)
  const range = (lo, hi) => lo + Math.floor(draw() * (hi - lo + 1))
  const parameters = ranges[family]
  if (parameters) next.geology = family === 'volcanic' ? 'volcanic' : 'plates'
  else if (p.geology === 'orbis') next.geology = 'plates'
  const defaults =
    parameters ??
    Object.fromEntries(
      Object.keys(landformDefaults)
        .filter((k) => k !== 'featureSeed')
        .map((k) => [k, [0, 100]]),
    )
  for (const [key, [lo, hi]] of Object.entries(defaults)) next[key] = range(lo, hi)
  next.impactVariety = range(10, 85)
  next.preImpactPct = range(10, 95)
  next.postImpactPct = range(10, 80)
  if (!p.coverage || p.medium === 'none' || p.coverage === 100) next.marginPct = next.gorgePct = 0
  if (!parameters) {
    // Keep ice and dust uncommon in mixed draws.
    if (draw() < 0.75) next.shellPct = next.fracturePct = 0
    if (draw() < 0.75) next.craterFillPct = 0
    if (p.medium === 'none') {
      const retained = next.geology === 'volcanic' ? (1 - next.resurfacePct * 0.01) ** 2 : 1
      next.impactDensity = Math.floor(draw() ** 2 * 501 * retained)
      next.craterletsPct = Math.floor(draw() ** 2 * 501 * retained)
    }
  }
  if (next.geology !== 'volcanic')
    next.provincePct = next.shieldPct = next.ventVariety = next.resurfacePct = 0
  return next
}
