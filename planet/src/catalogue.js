import { preset, flowDefaults } from './model.js'

// Resolve the interactive catalogue separately from the original solver
// fixtures. Saves contain all resolved values, including the geology switch.
const surfaces = {
  'Mixed coast': {
    landSeed: 12,
    upliftPct: 28,
    superUpliftPct: 46,
    basinPct: 38,
    marginPct: 50,
    gorgePct: 65,
  },
  // Retain the convergence at the windward uplift demonstration (site 163).
  'Rain shadow': {
    projectionPct: 0,
    landSeed: 35,
    upliftPct: 32,
    superUpliftPct: 94,
    marginPct: 30,
    gorgePct: 50,
  },
  'Water lakes': { landSeed: 41, basinPct: 82, upliftPct: 24, gorgePct: 62 },
  'Open ocean': { landSeed: 77 },
  'Pack ice': { landSeed: 19, shellPct: 40, fracturePct: 50, marginPct: 42 },
  'Dry plateau': {
    landSeed: 103,
    upliftPct: 77,
    superUpliftPct: 52,
    basinPct: 68,
    deepBasinPct: 52,
    wearPct: 70,
  },
  'Methane lakes': { landSeed: 53, basinPct: 80, marginPct: 60, gorgePct: 34, shellPct: 24 },
  'Bare rock': {
    landSeed: 86,
    deepBasinPct: 56,
    upliftPct: 44,
    impactDensity: 38,
    craterletsPct: 75,
    wearPct: 22,
    impactVariety: 50,
  },
}
export function labPreset(name) {
  const p = { ...preset(name), detailPct: 0 }
  Object.assign(p, flowDefaults(p.medium, p.humidity))
  if (!['water', 'none', 'methane'].includes(p.medium)) return p
  return { ...p, geology: p.geology === 'orbis' ? 'plates' : p.geology, detailPct: 80, ...surfaces[name] }
}
