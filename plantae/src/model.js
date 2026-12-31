import { foliage } from './foliage.js'

// Local photon fractions in 400–500, 500–600, 600–700 and 700–750 nm.
// Illustrative spectra at the organism, after atmosphere / water filtering.
export const spectra = {
  'Red-rich': [0.08, 0.14, 0.43, 0.35],
  Daylight: [0.27, 0.3, 0.31, 0.12],
  'Green-rich': [0.15, 0.64, 0.16, 0.05],
  'Blue-rich': [0.67, 0.22, 0.09, 0.02],
}
export const pigments = {
  // Relative photon use and illustrative base color under white light.
  Chlorophyll: [[0.87, 0.46, 1, 0.12], 0x53812c],
  Amber: [[1, 0.84, 0.3, 0.05], 0xc26c1b],
  Plum: [[0.55, 1, 0.62, 0.1], 0x903757],
  Obsidian: [[0.37, 0.48, 0.94, 0.83], 0x433754],
}
const substrates = { Rock: 0.41, Sand: 0.57, Loam: 1, Clay: 0.79 }
const scalar = (label, min, max, unit, hint, log = false) => ({ label, min, max, unit, hint, log })
const choice = (label, items, hint) => ({ label, items: Object.keys(items), hint })
const trait = (label, hint) => scalar(label, 0, 100, '', hint)
export const world = {
  gravity: scalar(
    'Surface gravity',
    0.1,
    3,
    ' g',
    'Earth multiples. Changes self-support and the weight of the water column.',
  ),
  wetness: trait('Wetness', 'Mean water regime · 0 arid, 60 moist, 75 saturated, 100 submerged'),
  temp: scalar('Temperature', -5, 40, ' °C', 'Mean growing-season air or water temperature'),
  soil: choice('Substrate', substrates, 'Generalized water retention'),
  pressure: scalar('Air pressure', 30, 180, ' kPa', 'Total atmospheric pressure'),
  oxygen: scalar('Oxygen', 2, 38, '%', 'Atmospheric O₂ by volume'),
  co2: scalar('Carbon dioxide', 100, 2400, ' ppm', 'Atmospheric CO₂ by volume', true),
  light: scalar('Photon flux', 10, 2000, ' µmol/m²/s', 'Mean incident photon flux, 400–750 nm', true),
  spectrum: choice('Spectrum', spectra, 'Photon mix at the organism, after local filtering'),
}
export const genes = {
  stature: scalar(
    'Axis length',
    0.025,
    100,
    ' m',
    'Potential shoot length before environmental effects',
    true,
  ),
  habit: trait('Dominance', 'Spreading colony → single upright leader'),
  forks: trait('Branching', 'Simple shoot → recursively divided crown'),
  spread: trait('Spread', 'Narrow forks → wide lateral growth'),
  support: trait('Rigidity', 'Flexible tissue → stiff woody axes'),
  blade: trait('Blade width', 'Bare tips → needles → broad blades'),
  foliage: choice('Foliage', foliage, 'Physical leaf or needle size and shoot structure'),
  storage: trait('Stem storage', 'Slim axes → water-storing stems. Rigidity shapes the trunk and ribs'),
  extension: choice(
    'Extension',
    {
      Upright: 0,
      Rhizome: 1,
      Runner: 2,
      Twining: 3,
      'Rock outcrop': 4,
      'Tree bark': 5,
      'Basal rosette': 6,
      'Pinnate fern': 7,
      Cushion: 8,
      Kelp: 9,
    },
    'Shoot extension or a lichen colony on a rock or bark surface',
  ),
  reproduction: choice(
    'Reproduction',
    { None: 0, Flowers: 1, Berries: 2, Nuts: 3, 'Seed heads': 4 },
    'Visible reproductive organs · compare at fixed seed',
  ),
  pigment: choice('Pigment', pigments, 'Inherited light response and illustrative color'),
}
export const conditions = {
  age: scalar(
    'Generative age',
    0,
    100,
    '%',
    '0 sprout · 50 mature · 100 late life. Independent of litter years.',
  ),
  lifecycle: choice(
    'Lifecycle',
    { Lifespan: 0, 'Continued growth': 1 },
    'Age into decline or keep extending and thickening',
  ),
  fate: choice(
    'End of life',
    { Natural: 0, 'Standing snag': 1, 'Seeded windfall': 2, 'Fallen trunk': 3, 'Fallen crown': 4 },
    'Natural uses durability and seed. Windfall can leave a trunk or carry a crown.',
  ),
  tilt: scalar('Axial tilt', 0, 90, '°', 'Obliquity of the spin axis'),
  latitude: scalar('Latitude', -90, 90, '°', 'Positive north, negative south'),
  orbit: scalar(
    'Orbit position',
    0,
    359,
    '°',
    '0° northward equinox · 90° northern summer · 270° northern winter',
  ),
  deciduous: scalar('Deciduousness', 0, 100, '%', 'Evergreen → full leaf drop during dormancy'),
  regrowth: scalar('Leaf regrowth', 0, 100, '%', 'How far the seasonal leaves can unfold on living shoots'),
  bloom: scalar(
    'Flower opening',
    0,
    100,
    '%',
    'How far flowers can open this season. Select Flowers under Reproduction.',
  ),
  dieback: scalar('Dieback', 0, 100, '%', '0 healthy · 100 standing dead. Lower branches tend to die first.'),
  retention: scalar(
    'Branch retention',
    0,
    100,
    '%',
    'Dead lateral branches shed → retained. Primary stems remain standing.',
  ),
}
export const ageDefaults = { age: 50, lifecycle: 'Lifespan', fate: 'Natural' }
export const conditionDefaults = {
  ...ageDefaults,
  tilt: 23.44,
  latitude: 45,
  orbit: 90,
  deciduous: 0,
  regrowth: 100,
  bloom: 100,
  dieback: 0,
  retention: 75,
}
export const fields = { ...world, ...genes, ...conditions }
export const keys = Object.keys(fields)
export const defaults = {
  ...conditionDefaults,
  gravity: 1,
  wetness: 55,
  temp: 22,
  soil: 'Loam',
  pressure: 101,
  oxygen: 21,
  co2: 420,
  light: 900,
  spectrum: 'Daylight',
  foliage: 'Automatic',
  storage: 0,
  extension: 'Upright',
  reproduction: 'None',
  stature: 3,
  habit: 72,
  forks: 68,
  spread: 64,
  support: 66,
  blade: 78,
  pigment: 'Chlorophyll',
}
export const studies = {
  'Growth forms': [{}, ['wetness', 'habit', 'forks']],
  'Plant lifecycles': [
    { stature: 10, habit: 84, forks: 70, spread: 81, support: 90, retention: 50, deciduous: 75 },
    ['age', 'retention'],
  ],
  'Snags & windfalls': [
    { age: 100, stature: 12, habit: 92, forks: 74, spread: 79, support: 91, fate: 'Natural' },
    ['fate', 'retention'],
  ],
  'Dominance × branching': [{}, ['habit', 'forks']],
  'Seasons & tilt': [
    {
      temp: 18,
      latitude: 52,
      habit: 81,
      forks: 70,
      spread: 78,
      support: 87,
      blade: 84,
      stature: 12,
      deciduous: 100,
    },
    ['orbit', 'deciduous', 'tilt'],
  ],
  'Dieback & retention': [
    { habit: 94, stature: 17, spread: 85, support: 92, blade: 49, forks: 78, dieback: 48, retention: 100 },
    ['dieback', 'retention'],
  ],
  'Dormant or dead': [
    {
      temp: 18,
      latitude: 52,
      orbit: 270,
      deciduous: 100,
      habit: 82,
      stature: 10,
      spread: 78,
      support: 87,
      forks: 68,
    },
    ['orbit', 'dieback', 'retention'],
  ],
  'Alien suns': [
    { stature: 1.1, habit: 48, blade: 80, support: 37, forks: 39 },
    ['spectrum', 'light', 'pigment'],
  ],
  Atmospheres: [{}, ['co2', 'oxygen', 'pressure']],
  'Climate bands': [{}, ['wetness', 'temp', 'soil']],
  'Lichen mat': [
    {
      temp: 9,
      soil: 'Rock',
      wetness: 48,
      extension: 'Rock outcrop',
      stature: 0.104,
      habit: 38,
      forks: 86,
      spread: 77,
      support: 30,
      blade: 0,
    },
    ['spread', 'habit', 'forks'],
  ],
  'Pinnate fern': [
    {
      extension: 'Pinnate fern',
      stature: 0.7,
      support: 22,
      habit: 44,
      spread: 62,
      blade: 61,
      forks: 0,
      temp: 19,
      wetness: 62,
    },
    ['wetness', 'spread', 'blade'],
  ],
  'Cushion plant': [
    { extension: 'Cushion', stature: 0.09, habit: 13, spread: 92, blade: 36, forks: 34 },
    ['spread', 'blade', 'wetness'],
  ],
  'Desert rosette': [
    {
      extension: 'Basal rosette',
      temp: 31,
      soil: 'Sand',
      wetness: 13,
      light: 1600,
      stature: 0.49,
      habit: 18,
      forks: 0,
      spread: 70,
      support: 48,
      blade: 94,
    },
    ['spread', 'blade', 'wetness'],
  ],
  'Columnar cactus': [
    {
      temp: 32,
      soil: 'Sand',
      wetness: 17,
      light: 1650,
      stature: 13,
      habit: 100,
      forks: 27,
      spread: 96,
      support: 16,
      storage: 79,
      blade: 0,
      reproduction: 'Flowers',
    },
    ['storage', 'forks', 'reproduction'],
  ],
  'Barrel cactus': [
    {
      temp: 29,
      soil: 'Sand',
      wetness: 15,
      light: 1700,
      stature: 0.72,
      habit: 100,
      forks: 0,
      support: 5,
      storage: 100,
      blade: 0,
      reproduction: 'Flowers',
    },
    ['storage', 'habit', 'reproduction'],
  ],
  'Grandidier’s baobab': [
    {
      foliage: 'Baobab',
      temp: 28,
      wetness: 37,
      stature: 28,
      habit: 100,
      forks: 98,
      spread: 92,
      support: 98,
      storage: 93,
      blade: 53,
    },
    ['storage', 'support', 'wetness'],
  ],
  'Madagascar octopus tree': [
    {
      foliage: 'Octopus tree',
      temp: 28,
      soil: 'Sand',
      wetness: 35,
      stature: 7,
      habit: 76,
      forks: 31,
      spread: 91,
      support: 36,
      storage: 49,
      blade: 20,
    },
    ['storage', 'spread', 'forks'],
  ],
  'Meadow blooms': [
    { stature: 0.55, habit: 53, forks: 22, spread: 57, support: 22, blade: 38, reproduction: 'Flowers' },
    ['forks', 'blade', 'reproduction'],
  ],
  'Fruit & nuts': [
    { stature: 3.4, habit: 74, forks: 57, spread: 76, support: 80, blade: 67, reproduction: 'Nuts' },
    ['habit', 'spread', 'reproduction'],
  ],
  'Twining vine': [
    {
      stature: 2,
      habit: 96,
      forks: 8,
      spread: 70,
      support: 18,
      blade: 88,
      extension: 'Twining',
      reproduction: 'Berries',
    },
    ['blade', 'spread', 'extension'],
  ],
  'Rhizome colony': [
    { stature: 0.8, habit: 25, forks: 0, support: 24, blade: 29, extension: 'Rhizome' },
    ['blade', 'habit', 'extension'],
  ],
  'Rainforest canopy': [
    {
      foliage: 'Tropical',
      temp: 27,
      wetness: 67,
      stature: 36,
      habit: 80,
      forks: 83,
      spread: 85,
      support: 88,
      blade: 98,
    },
    ['habit', 'spread', 'forks'],
  ],
  'Giant sequoia': [
    {
      foliage: 'Sequoia',
      temp: 18,
      wetness: 59,
      stature: 94,
      habit: 100,
      forks: 97,
      spread: 81,
      support: 99,
      blade: 22,
    },
    ['forks', 'spread', 'wetness'],
  ],
  'Fan palm': [
    {
      foliage: 'Fan palm',
      stature: 15,
      habit: 100,
      forks: 0,
      blade: 90,
      support: 86,
      wetness: 58,
      temp: 26,
      retention: 75,
    },
    ['gravity', 'wetness'],
  ],
  'Open pine': [
    {
      foliage: 'Pine',
      temp: 18,
      wetness: 54,
      stature: 34,
      habit: 98,
      forks: 73,
      spread: 84,
      support: 93,
      blade: 21,
      retention: 74,
    },
    ['gravity', 'wetness'],
  ],
  'Coastal conifers': [
    {
      foliage: 'Douglas fir',
      temp: 15,
      wetness: 64,
      stature: 52,
      habit: 98,
      forks: 97,
      spread: 72,
      support: 90,
      blade: 26,
    },
    ['wetness', 'light', 'temp'],
  ],
  'Prairie grass': [
    { temp: 23, wetness: 38, stature: 1.1, habit: 31, forks: 0, spread: 44, support: 17, blade: 18 },
    ['wetness', 'light', 'soil'],
  ],
  'Kelp bed': [
    {
      extension: 'Kelp',
      temp: 14,
      soil: 'Rock',
      wetness: 100,
      light: 550,
      spectrum: 'Blue-rich',
      stature: 7,
      habit: 28,
      forks: 14,
      spread: 65,
      support: 9,
      blade: 73,
      pigment: 'Amber',
    },
    ['habit', 'blade', 'light'],
  ],
  'Spring renewal': [
    {
      temp: 18,
      latitude: 52,
      stature: 1.6,
      forks: 53,
      support: 66,
      blade: 70,
      deciduous: 100,
      reproduction: 'Flowers',
    },
    ['regrowth', 'bloom'],
  ],
}
export const clamp = (t) => Math.max(0, Math.min(t, 1))
export const mix = (a, b, t) => a + (b - a) * t
const rad = Math.PI / 180

// Circular orbit, zero longitude at the northward equinox. The light geometry
// is separate from the illustrative, instantaneous temperature and bud cues.
export function season(p) {
  const lat = p.latitude * rad,
    phase = p.orbit * rad
  const sinTilt = Math.sin(p.tilt * rad)
  const decl = Math.asin(sinTilt * Math.sin(phase))
  const a = Math.sin(lat) * Math.sin(decl),
    b = Math.cos(lat) * Math.cos(decl)
  const daylight =
    b < 1e-12
      ? Math.abs(a) < 1e-12
        ? 12
        : a > 0
          ? 24
          : 0
      : (24 / Math.PI) * Math.acos(Math.max(-1, Math.min(1, -a / b)))
  const amplitude = Math.abs(Math.sin(lat)) * sinTilt
  const temp = p.temp - 32 * (amplitude - a)
  const rest = Math.max(clamp((11.75 - daylight) / 3), clamp((9 - temp) / 8))
  const autumn =
    p.latitude > 0 ? p.orbit > 90 && p.orbit <= 270 : p.latitude < 0 && (p.orbit > 270 || p.orbit <= 90)
  const transition =
    clamp(amplitude * 4) * clamp(1 - Math.abs(daylight - 12) / 3.5) * Math.abs(Math.cos(phase))
  // The orbit limits the two annual clocks. A slow flush can coexist with
  // open flowers, or a full crown with flowers still closed.
  const loss = (p.deciduous / 100) * Math.max(rest, autumn ? transition * 0.29 : 0)
  const flush = Math.min((p.regrowth ?? 100) / 100, 1 - Math.max(rest, autumn ? 0 : transition * 0.52))
  const summer = 0.5 + 0.5 * Math.sin(phase) * Math.sign(lat)
  const bloom = Math.min(
    (p.bloom ?? 100) / 100,
    clamp(1 - rest / 0.85) * mix(1, summer, clamp(amplitude * 4)),
  )
  const activity = (1 - rest) * (1 - p.dieback / 100)
  return { daylight, temp, rest, activity, loss, autumn, transition, flush, bloom }
}

export function valueAt(key, t, n) {
  const { items, min, max, log } = fields[key]
  // Keep existing grids on their original categories when new options are appended.
  if (key === 'reproduction' && n <= 4) return items[Math.round(t * 3)]
  if (key === 'extension' && n <= 6) return items[Math.round(t * 5)]
  if (items) return items[Math.round(t * (items.length - 1))]
  const v = log ? min * (max / min) ** t : mix(min, max, t)
  return key === 'gravity' ? +v.toFixed(2) : key === 'stature' ? +v.toPrecision(3) : Math.round(v)
}
export function format(key, v) {
  if (key === 'wetness' && (v === 0 || v === 100)) return v ? 'Immersed' : 'Arid'
  if (key === 'stature' && v < 1) return +(v * 100).toPrecision(3) + ' cm'
  return v + (fields[key].unit || '')
}

export function validate(seed, p) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295)
    throw Error('Seed must be a 32-bit unsigned integer.')
  for (const [key, { items, min, max }] of Object.entries(fields)) {
    if (key === 'gravity' && p[key] === undefined) continue
    const v = key === 'foliage' && p[key] === undefined ? 'Automatic' : p[key]
    if (items ? !items.includes(v) : !Number.isFinite(v) || v < min || v > max) throw Error('Invalid ' + key)
  }
}

// Dimensionless visual response curves. The constants are hypotheses, not measured fits.
export function express(p, site = {}) {
  const submerged = clamp((p.wetness - 75) / 25)
  const supply = clamp((p.wetness / 55) * substrates[p.soil])
  const water = mix(clamp(supply + (site.waterDelta || 0)), 1, submerged)
  const warmth = Math.exp(-(((p.temp - mix(23, 15, submerged)) / 20) ** 2))
  const pCO2 = (p.pressure * p.co2) / 1000 // Pa
  const pO2 = (p.pressure * p.oxygen) / 100 // kPa
  const carbon = Math.max(0, pCO2 - 0.21 * pO2 * Math.exp(0.04 * (p.temp - 25)))
  const air = ((carbon / (carbon + 17 + 0.65 * pO2)) * pO2) / (pO2 + 1.5)
  // Atmospheric gases cease to govern carbon supply under water.
  const gas = mix(air, 0.54, submerged)
  const match = spectra[p.spectrum].reduce((sum, f, i) => sum + f * pigments[p.pigment][0][i], 0)
  const usable = match * p.light * (site.transmission ?? 1)
  const irradiance = usable / (usable + 310)
  const energy = clamp(1.57 * Math.sqrt(gas * irradiance * warmth) * (0.17 + 0.83 * water))
  const cycle = season(p)
  const vigor = 0.12 + 0.88 * energy
  const habit = p.habit / 100
  const storage = (p.storage / 100) * (1 - submerged)
  const swollen = storage ** 2
  const succulent = storage * clamp((0.8 - p.support / 100) * 2)
  const bottle = storage * clamp((p.support / 100 - 0.52) * 2.5)
  const wood = (p.support / 100) * (1 - submerged)
  const earthReach = p.stature * vigor * (1 - 0.18 * submerged)
  const gravity = p.gravity ?? 1
  // Relative self-weight limit at fixed basal section (Greenhill scaling).
  // Partial support from a host or buoyancy reduces the effective load.
  const mat = ['Rock outcrop', 'Tree bark'].includes(p.extension)
  const support = mat ? 0 : (1 - submerged) * (p.extension === 'Twining' ? 0.18 : 1)
  const load = 1 + (gravity - 1) * support
  const structuralReach = earthReach * Math.min(1.35, load ** (-1 / 3))
  // rho*g*h in MPa. Available head is an illustrative water-dependent
  // budget after reserving part of the tension for flow resistance.
  const hydraulicLimit = (0.45 + 0.85 * water) / (0.00980665 * gravity)
  const reach = mat || submerged === 1 ? earthReach : Math.min(structuralReach, hydraulicLimit)
  const spread = p.spread / 100
  const blade = p.blade / 100
  return {
    storage,
    succulent,
    bottle,
    swollen,
    submerged,
    water,
    warmth,
    pCO2,
    pO2,
    gas,
    match,
    usable,
    potentialEnergy: energy,
    energy: energy * cycle.activity,
    season: cycle,
    habit,
    wood,
    reach,
    earthReach,
    gravity,
    hydraulicLimit,
    structuralReach,
    spread,
    blade,
    lift: mix(0.05 + 0.95 * habit, 0.9, submerged),
    branch: (p.forks / 100) * (0.38 + 0.62 * energy) * (1 - 0.45 * submerged),
    width: blade * (0.47 + 0.53 * water) * (1.17 - 0.29 * irradiance),
    shade: 1 - irradiance,
  }
}
