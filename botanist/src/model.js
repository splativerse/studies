import { defaults, studies, clamp } from '../../plantae/src/model.js'
import { randomStream } from '../../plantae/src/grow.js'
import { climates, classify } from './climate.js'

// Illustrative local contexts, never implied by the climate code alone.
// Latitude N, elevation m, daily mean surface sunlight W/m², substrate,
// Plantae moisture index, then growth forms in descending sampling weight.
export const sites = {
  Af: [3, 120, 177, 'Clay', 71, 'canopy vine fern palm understory mat'],
  Am: [14, 210, 195, 'Loam', 64, 'canopy palm bamboo vine seasonal fern'],
  Aw: [12, 440, 224, 'Loam', 42, 'tallgrass savanna seasonal forb bottle'],
  BWh: [25, 320, 262, 'Sand', 6, 'shrub rosette cactus annual tuft'],
  BWk: [41, 1220, 204, 'Rock', 9, 'shrub tuft annual cushion'],
  BSh: [19, 500, 237, 'Sand', 23, 'tuft thorn savanna annual rosette'],
  BSk: [44, 850, 180, 'Loam', 28, 'tuft sage forb grass'],
  Csa: [37, 160, 208, 'Rock', 35, 'oak scrub pine annual tuft'],
  Csb: [40, 310, 182, 'Loam', 42, 'oak pine scrub forb grass'],
  Csc: [47, 1520, 152, 'Rock', 44, 'pine heath tuft cushion'],
  Cwa: [26, 550, 165, 'Clay', 53, 'seasonal bamboo laurel fern grass'],
  Cwb: [22, 1750, 192, 'Loam', 51, 'pine oak grass forb fern'],
  Cwc: [20, 3230, 209, 'Rock', 43, 'tuft heath cushion forb'],
  Cfa: [31, 130, 166, 'Loam', 61, 'laurel hardwood pine vine fern palm'],
  Cfb: [50, 220, 128, 'Loam', 59, 'hardwood fir fern grass heath forb'],
  Cfc: [59, 120, 98, 'Loam', 61, 'fir heath sedge mat birch'],
  Dsa: [40, 920, 199, 'Loam', 34, 'oak pine grass sage'],
  Dsb: [45, 1150, 174, 'Loam', 41, 'pine fir grass scrub'],
  Dsc: [57, 1300, 147, 'Rock', 36, 'pine larch heath tuft mat'],
  Dsd: [63, 800, 129, 'Rock', 31, 'larch birch mat tuft'],
  Dwa: [39, 220, 165, 'Loam', 49, 'hardwood pine grass forb'],
  Dwb: [47, 460, 150, 'Loam', 45, 'birch pine larch grass'],
  Dwc: [56, 610, 132, 'Loam', 39, 'larch pine birch heath mat'],
  Dwd: [64, 460, 115, 'Rock', 32, 'larch heath mat sedge'],
  Dfa: [42, 180, 158, 'Loam', 55, 'hardwood grass pine forb'],
  Dfb: [49, 280, 140, 'Loam', 55, 'hardwood birch fir pine fern forb'],
  Dfc: [58, 330, 120, 'Loam', 52, 'fir pine birch heath mat sedge'],
  Dfd: [65, 320, 111, 'Rock', 42, 'larch birch heath mat'],
  ET: [70, 140, 93, 'Rock', 47, 'sedge mat cushion heath tuft'],
  EF: [78, 2150, 98, 'Ice', 0, ''],
}
export const forms = {
  canopy: ['Evergreen broadleaf', 'Rainforest canopy', { forks: 69 }],
  vine: ['Climbing liana', 'Twining vine', { stature: 8 }],
  palm: ['Fan palm', 'Fan palm', {}],
  fern: ['Forest fern', 'Pinnate fern', {}],
  bamboo: [
    'Clonal cane',
    'Rhizome colony',
    { foliage: 'Bamboo', habit: 51, support: 82, stature: 5, forks: 25, blade: 26 },
  ],
  understory: ['Understory shrub', 'Fruit & nuts', { stature: 1.6, reproduction: 'Berries' }],
  seasonal: [
    'Dry-season broadleaf',
    null,
    { foliage: 'Teak', stature: 17, deciduous: 88, support: 88, habit: 78 },
  ],
  savanna: [
    'Flat-topped tree',
    null,
    { foliage: 'Acacia', stature: 7, habit: 68, forks: 75, spread: 96, support: 94, blade: 33 },
  ],
  bottle: ['Water-storing tree', 'Grandidier’s baobab', {}],
  thorn: [
    'Thorn scrub',
    null,
    { foliage: 'Small leaf', habit: 48, forks: 60, blade: 17, support: 84, stature: 1.6 },
  ],
  cactus: ['Columnar succulent', 'Columnar cactus', {}],
  rosette: ['Succulent rosette', 'Desert rosette', { storage: 29 }],
  shrub: [
    'Desert shrub',
    null,
    { foliage: 'Small leaf', habit: 41, spread: 85, support: 74, blade: 24, stature: 0.9 },
  ],
  annual: ['Rain-pulse annual', 'Meadow blooms', { stature: 0.22 }],
  tuft: ['Bunchgrass', 'Prairie grass', { stature: 0.37, habit: 20 }],
  tallgrass: ['Tall savanna grass', 'Prairie grass', { stature: 2.2 }],
  grass: ['Perennial grass', 'Prairie grass', {}],
  sage: ['Sagebrush form', null, { foliage: 'Small leaf', habit: 44, stature: 0.65, blade: 28, support: 75 }],
  scrub: ['Evergreen scrub', null, { habit: 46, stature: 1.4, blade: 48, support: 83 }],
  oak: [
    'Hard-leaved oak',
    null,
    { foliage: 'Oak', stature: 9, habit: 69, spread: 92, support: 93, blade: 67, reproduction: 'Nuts' },
  ],
  laurel: ['Laurel forest tree', null, { foliage: 'Laurel', stature: 18, habit: 84, blade: 83, support: 86 }],
  hardwood: ['Deciduous canopy', 'Seasons & tilt', { stature: 21 }],
  fir: ['Fir or spruce', 'Coastal conifers', { foliage: 'Fir', stature: 28, forks: 76 }],
  pine: ['Open pine', 'Open pine', {}],
  larch: [
    'Deciduous conifer',
    'Coastal conifers',
    { foliage: 'Larch', stature: 14, forks: 65, deciduous: 100 },
  ],
  birch: ['Birch form', 'Seasons & tilt', { foliage: 'Birch', stature: 10, habit: 86, blade: 57, forks: 56 }],
  forb: ['Flowering forb', 'Meadow blooms', {}],
  sedge: ['Sedge colony', 'Rhizome colony', { stature: 0.34 }],
  heath: [
    'Dwarf heath',
    null,
    {
      foliage: 'Small leaf',
      stature: 0.38,
      habit: 31,
      forks: 40,
      support: 60,
      blade: 48,
      reproduction: 'Berries',
    },
  ],
  mat: ['Lichen mat', 'Lichen mat', {}],
  cushion: ['Cushion plant', 'Cushion plant', {}],
  grama: ['Blue grama', 'Prairie grass', { stature: 0.32, habit: 25, spread: 70, blade: 11 }],
  buffalo: [
    'Buffalograss',
    'Prairie grass',
    { stature: 0.16, habit: 15, spread: 89, blade: 13, extension: 'Runner' },
  ],
  little: ['Little bluestem', 'Prairie grass', { stature: 0.92, habit: 36, blade: 17 }],
  wheat: [
    'Western wheatgrass',
    'Prairie grass',
    { stature: 0.64, habit: 29, blade: 19, extension: 'Rhizome' },
  ],
  big: ['Big bluestem', 'Prairie grass', { stature: 2.1, habit: 41, blade: 23 }],
  switchgrass: ['Switchgrass', 'Prairie grass', { stature: 1.5, habit: 35, spread: 68, blade: 24 }],
  indian: ['Indiangrass', 'Prairie grass', { stature: 1.85, habit: 42, blade: 21 }],
}

// Local assemblages can vary without a change of climate code.
export const habitats = ['Reference', 'Grassland', 'Woodland', 'Shrubland', 'Wet meadow', 'Palm grove']
export const geology = [
  'Site estimate',
  'Soil only',
  'River gravel',
  'Desert pavement',
  'Frost scree',
  'Woodland till',
  'Basalt over tephra',
  'Ropy lava',
  'Clinker',
  'Black sand',
]
function coastal(code, habitat) {
  return habitat === 'Palm grove' && code.startsWith('A')
}
function substrate(code, habitat, layer) {
  if (code === 'EF') return 'Ice'
  if (layer === 'Black sand' || coastal(code, habitat)) return 'Sand'
  return sites[code][3]
}
const prairie = {
  Shortgrass: 'grama buffalo tuft forb annual',
  'Mixed-grass': 'little wheat grama forb big',
  Tallgrass: 'big switchgrass indian forb little',
}
function community(code, weather, habitat) {
  const reference = pool(code)
  const group = (name, ids) => ({ name, ids: ids.split(' ') })
  if (habitat && habitat !== 'Reference' && !code.startsWith('E')) {
    const mm = avg(weather.rain) * 12
    const tropical = code.startsWith('A') || code === 'BSh'
    const cool = /[cd]$/.test(code)
    if (coastal(code, habitat)) return group('Palm grove', 'palm tuft understory forb')
    if (habitat === 'Grassland' && !code.startsWith('BW')) {
      if (tropical) return group('Savanna grassland', 'tallgrass tuft forb savanna annual')
      if (cool) return group('Upland grassland', 'tuft sedge heath cushion mat')
      const band = mm < 375 ? 'Shortgrass' : mm < 625 ? 'Mixed-grass' : 'Tallgrass'
      return group(band, prairie[band])
    }
    if (habitat === 'Wet meadow')
      return group('Wet meadow', tropical ? 'sedge tallgrass fern forb' : 'sedge grass forb tuft')
    if (habitat === 'Shrubland')
      return group(
        'Shrubland',
        tropical
          ? 'thorn shrub tuft annual'
          : cool
            ? 'heath mat tuft cushion'
            : code.startsWith('B')
              ? 'sage tuft shrub annual'
              : 'scrub heath grass forb',
      )
    if (habitat === 'Woodland' && !code.startsWith('BW')) {
      const trees = reference.filter((id) =>
        [
          'canopy',
          'palm',
          'seasonal',
          'bottle',
          'savanna',
          'oak',
          'pine',
          'hardwood',
          'fir',
          'birch',
          'larch',
          'laurel',
        ].includes(id),
      )
      return group(
        'Woodland',
        [...new Set([...(trees.length ? trees : [tropical ? 'savanna' : 'pine']), ...reference])].join(' '),
      )
    }
  }
  return { name: 'Reference', ids: reference }
}

export const initial = { from: 'Cfb', to: 'Dfc', position: 35, spread: 55, seed: 1729, age: 50 }
export function settings(input) {
  const out = {}
  for (const k in initial) {
    const v = input[k]
    if (
      k === 'from' || k === 'to'
        ? typeof v !== 'string' || !Object.hasOwn(sites, v)
        : !Number.isInteger(v) || v < 0 || v > (k === 'seed' ? 4294967295 : 100)
    )
      throw Error('Invalid ' + k)
    out[k] = v
  }
  out.gravity = input.gravity === undefined ? 1 : input.gravity
  if (!Number.isFinite(out.gravity) || out.gravity < 0.1 || out.gravity > 3) throw Error('Invalid gravity')
  if (input.habitat !== undefined) {
    if (!habitats.includes(input.habitat)) throw Error('Invalid habitat')
    out.habitat = input.habitat
  }
  out.geology = input.geology ?? 'Site estimate'
  out.stones = input.stones ?? 50
  out.density = input.density ?? 100
  if (!Number.isInteger(out.density) || out.density < 0 || out.density > 150)
    throw Error('Invalid stand density')
  out.flowerDensity = input.flowerDensity ?? 100
  if (!Number.isInteger(out.flowerDensity) || out.flowerDensity < 0 || out.flowerDensity > 150)
    throw Error('Invalid wildflower density')
  out.grassDensity = input.grassDensity ?? 100
  if (!Number.isInteger(out.grassDensity) || out.grassDensity < 0 || out.grassDensity > 150)
    throw Error('Invalid grass density')
  if (!geology.includes(out.geology) || !Number.isInteger(out.stones) || out.stones < 0 || out.stones > 100)
    throw Error('Invalid ground controls')
  return out
}
const mix = (a, b, t) => a + (b - a) * t
const avg = (a) => a.reduce((s, v) => s + v, 0) / a.length
const round = (x) => Number(x.toFixed(4))
export function between(from, to, t) {
  const a = climates[from],
    b = climates[to]
  const interpolate = (key) => a[key].map((v, i) => mix(v, b[key][i], t))
  return { temp: interpolate('temp'), rain: interpolate('rain') }
}
export function environment(weather, from, to, t, local = false, habitat = 'Reference', layer) {
  const code = classify(weather)
  const value = (i) => mix(sites[from][i], sites[to][i], t)
  const soil = substrate(code, habitat, layer)
  const { temp, rain } = weather
  const altitude = coastal(code, habitat) ? 6 : value(1),
    solar = value(2)
  const baseline = local ? between(from, to, t) : weather
  const moistureShift = local
    ? 14 * Math.log(avg(rain) / avg(baseline.rain)) - 0.45 * (avg(temp) - avg(baseline.temp))
    : 0
  // A raised water table is a site assumption independent of monthly rainfall.
  const floor = habitat === 'Wet meadow' && !code.startsWith('E') ? 63 : 1
  const wetness = soil === 'Ice' ? 0 : Math.round(Math.min(74, Math.max(floor, value(4) + moistureShift)))
  const moisture = (({ Sand: 0.22, Loam: 0.39, Clay: 0.47, Rock: 0.16 }[soil] ?? 0) * wetness) / 75
  const pressure = 101.29 * ((15.04 - 0.00649 * altitude + 273.1) / 288.08) ** 5.256
  const growing = temp.filter((v) => v > 5)
  return {
    code,
    monthlyTemperatureC: temp.map(round),
    monthlyPrecipitationMm: rain.map(round),
    annualTemperatureC: round(avg(temp)),
    annualTemperatureK: round(avg(temp) + 273.15),
    annualPrecipitationMm: round(avg(rain) * 12),
    coldestMonthC: round(Math.min(...temp)),
    warmestMonthC: round(Math.max(...temp)),
    growingMonths: growing.length,
    growingTemperatureC: growing.length ? round(avg(growing)) : null,
    latitudeDegN: round(value(0)),
    elevationM: round(altitude),
    pressureKPa: round(pressure),
    surfaceSolarWm2: round(solar),
    stellarFluxWm2: 1361,
    thermalEmissionWm2: round(avg(temp.map((v) => 0.97 * 5.670374419e-8 * (v + 273.15) ** 4))),
    soil,
    soilWaterFraction: soil === 'Ice' ? null : round(moisture),
    wetness,
    co2Ppm: 420,
    oxygenPercent: 21,
    daylightPPFD: Math.round(solar * 4),
  }
}
function pool(code) {
  const list = sites[code][5]
  return list ? list.split(' ') : []
}
export function profileFile() {
  return {
    version: 1,
    study: 'botanist-profiles',
    synthetic: true,
    conventions: {
      monthly: 'January to December, Northern Hemisphere',
      growingMonths: 'Number of monthly means above 5 °C',
      growingTemperatureC: 'Average over growing months. Null when none qualify.',
      context:
        'Illustrative latitude, elevation, soil, wetness and sunlight. Pressure from standard atmosphere.',
      gasMix: 'Fixed Earth scenario. CO2 in ppm and oxygen in volume percent.',
      soilWaterFraction: 'Estimated m³/m³. Null for ice and exposed nunatak rock.',
      wetness: 'Plantae index 0–100',
      daylightPPFD: 'Approximate µmol/m²/s',
      thermalEmissionWm2: 'Upward longwave proxy at emissivity 0.97',
      surfaceSolarWm2: 'Daily mean incoming shortwave at surface',
      stellarFluxWm2: 'Top of atmosphere, normal incidence',
      weight: 'Illustrative sampling probability within class',
    },
    profiles: references(),
  }
}
export function references() {
  return Object.values(climates).map((c) => ({
    ...environment(c, c.code, c.code, 0),
    gravityG: 1,
    name: c.name,
    ...(c.code === 'EF' ? { conditionalForms: [{ id: 'mat', host: 'Rock outcrop' }] } : {}),
    growthForms: pool(c.code).map((id, i, list) => ({
      id,
      name: forms[id][0],
      weight: ((list.length - i) * 2) / (list.length * (list.length + 1)),
    })),
  }))
}

// Antithetic draws keep the same local anomalies while moving the mean.
// The logarithmic precipitation multiplier is normalized to unit mean.
export function anomalies(seed, spread) {
  const rand = randomStream(seed ^ 0xb073)
  const normal = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(Math.PI * 2 * rand())
  const width = spread / 100
  const draws = []
  let total = 0
  for (let i = 0; i < 256; i++) {
    const offset = normal() * 4 * width
    const slope = normal() * 2 * width
    const wet = normal() * 0.55 * width
    for (const sign of [1, -1]) {
      const factor = Math.exp(sign * wet)
      total += factor
      draws.push({ offset: sign * offset, slope: sign * slope, factor })
    }
  }
  for (const d of draws) d.factor *= draws.length / total
  return draws
}
export function localWeather(mean, d) {
  return {
    temp: mean.temp.map((v, i) => v + d.offset - d.slope * Math.cos((Math.PI * i) / 6)),
    rain: mean.rain.map((v) => v * d.factor),
  }
}
export function distribution(mean, draws) {
  const counts = {}
  for (const d of draws) {
    const code = classify(localWeather(mean, d))
    counts[code] = (counts[code] || 0) + 1
  }
  return Object.entries(counts)
    .map(([code, n]) => ({ code, n, weight: n / draws.length }))
    .sort((a, b) => b.n - a.n)
}
export function transect(input) {
  const s = settings(input)
  const draws = anomalies(s.seed, s.spread)
  return Array.from({ length: 51 }, (_, i) => distribution(between(s.from, s.to, i / 50), draws))
}
export function toleratesShade(id) {
  return ['fern', 'mat', 'vine', 'understory'].includes(id)
}
function lineage(s, id, env, offset = 0) {
  const [name, preset, traits] = forms[id]
  const params = { ...defaults, ...(studies[preset]?.[0] || {}), ...traits }
  const seed = (s.seed + offset + Math.imul(Object.keys(forms).indexOf(id) + 1, 7919)) >>> 0
  const rand = randomStream(seed)
  const shade = toleratesShade(id)
  const parameters = {
    ...params,
    age: s.age,
    gravity: s.gravity,
    extension: id === 'mat' && !['Rock', 'Ice'].includes(env.soil) ? 'Tree bark' : params.extension,
    latitude: env.latitudeDegN,
    pressure: env.pressureKPa,
    temp: Math.max(-5, Math.min(40, env.growingTemperatureC ?? env.warmestMonthC)),
    wetness: env.wetness,
    light: Math.round(env.daylightPPFD * (shade ? 0.32 : 1)),
    soil: env.soil === 'Ice' ? 'Rock' : env.soil,
    co2: env.co2Ppm,
    oxygen: env.oxygenPercent,
    stature: Math.min(100, Math.max(0.025, round(params.stature * (0.86 + 0.28 * rand())))),
    spread: Math.round(100 * clamp((params.spread + 14 * rand() - 7) / 100)),
  }
  if (Object.hasOwn(prairie, env.habitat)) {
    // A late-season snapshot. Some clumps are still vegetative.
    if (preset === 'Prairie grass' && (id === 'wheat' || rand() < 0.48))
      parameters.reproduction = 'Seed heads'
    if (id === 'forb') {
      const height = { Shortgrass: 0.36, 'Mixed-grass': 0.89, Tallgrass: 1.35 }
      parameters.stature = round(height[env.habitat] * (0.9 + 0.2 * rand()))
      parameters.habit = 66
    }
  }
  if (id === 'mat' && env.habitat === 'Nunatak') {
    // Exposed crust. Keep branching sparse and avoid forest shade.
    Object.assign(parameters, { habit: 9, forks: 6, light: env.daylightPPFD })
    return { name: 'Rock lichen', id, version: 1, seed, parameters }
  }
  if (id === 'palm' && env.habitat === 'Palm grove') {
    Object.assign(parameters, {
      foliage: 'Coconut palm',
      retention: 12,
      stature: round(parameters.stature * 1.25),
    })
    return { name: 'Coconut palm', id, version: 1, seed, parameters }
  }
  return { name, id, version: 1, seed, parameters }
}
export function survey(input) {
  const s = settings(input),
    t = s.position / 100
  const weather = between(s.from, s.to, t)
  const env = environment(weather, s.from, s.to, t, false, s.habitat, s.geology)
  const draws = anomalies(s.seed, s.spread)
  const weights = distribution(weather, draws)
  const samples = draws.map((d) => localWeather(weather, d))
  // Model a local window across exposed rock, without warming the EF
  // climate. A separate seeded order makes exposure nested as cover rises.
  const exposure = randomStream(s.seed ^ 0x762b)
  const ice = samples.filter((sample) => classify(sample) === 'EF')
  const fraction = ['Site estimate', 'Frost scree'].includes(s.geology) ? s.stones / 500 : 0
  const exposed = new Set(
    ice
      .map((sample) => ({ sample, order: exposure() }))
      .sort((a, b) => a.order - b.order)
      .slice(0, Math.round(ice.length * fraction))
      .map(({ sample }) => sample),
  )
  const localCommunity = (code, sample) =>
    exposed.has(sample) ? { name: 'Nunatak', ids: ['mat'] } : community(code, sample, s.habitat)
  const groups = new Map()
  const habitats = {},
    soils = {}
  for (const sample of samples) {
    const code = classify(sample)
    const { name, ids } = localCommunity(code, sample)
    const key = code + '/' + name
    if (!groups.has(key)) groups.set(key, { code, name, ids, places: [] })
    groups.get(key).places.push(sample)
    habitats[name] = (habitats[name] ?? 0) + 1 / samples.length
    const soil = exposed.has(sample) ? 'Rock' : substrate(code, s.habitat, s.geology)
    soils[soil] = (soils[soil] ?? 0) + 1 / samples.length
  }
  function site(sample) {
    const e = environment(sample, s.from, s.to, t, true, s.habitat, s.geology)
    e.gravityG = s.gravity
    e.habitat = localCommunity(e.code, sample).name
    if (exposed.has(sample)) {
      e.soil = 'Rock'
      // Moisture pulses from snow and vapour, no soil reservoir.
      e.wetness = 8
      e.soilWaterFraction = null
    }
    return e
  }
  const shares = new Map()
  let bare = 0
  for (const { code, ids, places } of [...groups.values()].sort(
    (a, b) => b.places.length - a.places.length,
  )) {
    const weight = places.length / samples.length
    if (!ids.length) bare += weight
    const total = (ids.length * (ids.length + 1)) / 2
    ids.forEach((id, i) => {
      const contribution = (weight * (ids.length - i)) / total
      if (!shares.has(id)) shares.set(id, { weight: 0, origins: {}, sources: [] })
      const record = shares.get(id)
      record.weight += contribution
      record.origins[code] = (record.origins[code] ?? 0) + contribution
      record.sources.push({ contribution, places })
    })
  }
  const plants = Array.from(shares, ([id, { weight, origins, sources }]) => {
    const index = Object.keys(forms).indexOf(id)
    const pick = randomStream(s.seed ^ Math.imul(4621, index + 1))
    let r = pick() * weight
    const { places } = sources.find((source) => (r -= source.contribution) < 0) ?? sources.at(-1)
    const localEnv = site(places[Math.floor(pick() * places.length)])
    return {
      ...lineage(s, id, localEnv),
      weight,
      origins,
      sourceClimate: localEnv.code,
      environment: localEnv,
    }
  }).sort((a, b) => b.weight - a.weight)
  const rand = randomStream(s.seed ^ 0x5a72)
  const plots = Array.from({ length: 32 }, (_, i) => {
    const sample = samples[Math.floor(rand() * samples.length)]
    const local = site(sample)
    const { ids } = localCommunity(local.code, sample)
    let r = (rand() * ids.length * (ids.length + 1)) / 2
    const id = ids.find((_, k) => (r -= ids.length - k) < 0)
    return { environment: local, plant: id ? lineage(s, id, local, Math.imul(i + 1, 104729)) : null }
  })
  env.gravityG = s.gravity
  env.habitat = community(env.code, weather, s.habitat).name
  return {
    study: 'botanist',
    version: 1,
    settings: s,
    environment: env,
    weights,
    habitats,
    soils,
    plants,
    bare,
    plots,
  }
}
