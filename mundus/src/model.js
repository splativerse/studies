import { climate, circulation, createFlow } from '../../atmos/src/flow.js'
import { weather } from '../../atmos/src/weather.js'
import { defaults, titan, controlsFor } from '../../atmos/src/model.js'
import { deckParams, decks } from '../../atmos/src/decks.js'
import { clamp, stream } from '../../atmos/src/volume.js'
import { belts } from './belts.js'
import { storms, stormDefaults } from './storms.js'
import { waveField, history, waveDefaults } from './waves.js'
import { geography, reservoir } from './inputs.js'
import { surface, outflow, shapeCloud } from './ventus.js'

export const media = {
  water: 'Water · air',
  methane: 'Methane · nitrogen',
  jovian: 'Water · Jupiter',
  saturn: 'Water · Saturn',
  uranus: 'Methane ice · Uranus',
  neptune: 'Methane ice · Neptune',
  none: 'Airless',
}
export const worlds = {
  'Mixed coast': {},
  'Rain shadow': { left: 'flat', peakKm: 6, coverage: 42, jet: 1.7 },
  'Water lakes': { coverage: 8, right: 'warm', humidity: 60, eddies: 9 },
  'Open ocean': { coverage: 100, left: 'cold', right: 'warm', bands: 1.5, jet: 1.35 },
  'Pack ice': { coverage: 84, left: 'cold', right: 'ice', temperature: 3, humidity: 68, spin: 0.55 },
  'Dry plateau': {
    coverage: 0,
    humidity: 15,
    temperature: 36,
    jet: 1.5,
    eddies: 4,
    peakKm: 7,
    left: 'flat',
    right: 'dry',
  },
  'Methane lakes': {
    medium: 'methane',
    coverage: 28,
    humidity: 87,
    left: 'cold',
    right: 'warm',
    radiusKm: 2575,
    jet: 0.55,
    spin: 0.35,
    drift: 0.4,
    eddies: 10,
  },
  'Bare rock': { medium: 'none', radiusKm: 1737, coverage: 0, humidity: 0, left: 'flat', right: 'dry' },
  'Narrow jets': {
    medium: 'jovian',
    crown: 8,
    polar: 0.55,
    jets: 'rings',
    systems: 'paired',
    exchange: 0.1,
    radiusKm: 69911,
    bands: 5,
    jet: 0.65,
    spin: 0.23,
    eddies: 18,
    inflow: 0.35,
    humidity: 82,
  },
  'Wide belts': {
    medium: 'saturn',
    lobes: 6,
    polar: 1.45,
    jets: 'alternating',
    systems: 'paired',
    exchange: 0.1,
    radiusKm: 58232,
    bands: 3.5,
    jet: 1,
    spin: 0.2,
    eddies: 7,
    inflow: 0.2,
    humidity: 88,
  },
  Retrograde: {
    medium: 'uranus',
    jets: 'single',
    systems: 'paired',
    exchange: 0.1,
    radiusKm: 25362,
    bands: 2,
    jet: -1.2,
    spin: 0.25,
    eddies: 4,
    inflow: 0.35,
    humidity: 71,
  },
  'Fast jets': {
    medium: 'neptune',
    jets: 'alternating',
    systems: 'paired',
    exchange: 0.1,
    radiusKm: 24622,
    bands: 2.75,
    jet: 2.5,
    spin: 0.75,
    eddies: 8,
    inflow: 0.65,
    humidity: 78,
  },
}
const days = { water: 24, methane: 383, jovian: 10, saturn: 11, uranus: 17, neptune: 16, none: 24 }
function columnFor(medium) {
  return Object.hasOwn(decks, medium)
    ? { ...defaults, ...deckParams(medium) }
    : medium === 'methane'
      ? { ...defaults, ...titan }
      : defaults
}
export function planetDefaults(medium) {
  const { pressure, gravity } = columnFor(medium)
  return {
    ovalChance: Object.hasOwn(decks, medium) ? 35 : 0,
    chemistrySeed: 2,
    mixing: 1,
    bandContrast: { saturn: 68, uranus: 18, neptune: 9 }[medium] ?? 100,
    cloudTint: 72,
    gravity,
    launchHpa: medium === 'none' ? 0 : pressure,
    dayHours: days[medium],
  }
}
export function planetLimits(medium) {
  const { gravity, pressure } = controlsFor(columnFor(medium))
  return { gravity, launchHpa: medium === 'none' ? { min: 0, max: 0, step: 1 } : pressure }
}
export function preset(name) {
  if (!Object.hasOwn(worlds, name)) throw Error('Unknown world')
  const { pressure, ...air } = climate
  return {
    ...air,
    ...circulation,
    ...waveDefaults,
    ...stormDefaults,
    ...planetDefaults(worlds[name].medium ?? 'water'),
    world: name,
    latitude: 0,
    linked: true,
    latitudeB: 0,
    longitudeB: 0,
    gaps: 52,
    flight: 0,
    heading: 0,
    pitch: -7,
    altitude: 4,
    elevation: 25,
    opacity: 0.29,
    night: 4,
    exposure: 0,
    lightning: 'off',
    currentPct: 2,
    layers: 2,
    upperMS: 32,
    coupling: 0.8,
    medium: 'water',
    coverage: 61,
    peakKm: 4,
    landSeed: 27,
    left: 'dry',
    right: 'mixed',
    mode: 'fluid',
    tick: 64,
    longitude: 0,
    layer: 'cloud',
    site: 152,
    ...worlds[name],
  }
}
// Match the primary jet's adjacent extrema at the provider's reference latitude.
export function bandScale(radiusKm, spacingM, latitude = 45) {
  const factor = (Math.PI * radiusKm * 1000) / (5.6 * Math.cos((latitude * Math.PI) / 180) * spacingM)
  if (!(spacingM > 0 && Math.abs(latitude) < 90 && factor >= 0.25 && factor <= 6))
    throw Error('Jet spacing outside grid range')
  return factor
}

function atmosphere(base, boundary) {
  if (!base) return boundary
  const giant = !!base.deck,
    ice = base.liquid === 'methane',
    minRH = giant ? 35 : 55
  return {
    ...boundary,
    minRH,
    overview(w) {
      // Convert the common thermal anomaly to the local deck's own units.
      if (ice) w.temp = clamp(base.temp + 0.18 * (w.temp - 21), giant ? 70 : 92, giant ? 89 : 101)
      else w.temp = clamp(base.temp + w.temp - 21, -5, 38)
      const force = w.lift
      w.lift = clamp((force * base.lift) / 1.75, 0, giant ? base.windowKm : 4)
      w.lapse = clamp(base.lapse + 0.12 * (w.lapse - 7), giant ? 0.1 : 0.3, giant ? 3 : 2)
      w.cap = clamp(base.cap + 0.4 * (w.cap - 5), 1, giant ? base.windowKm : 11)
      w.width = clamp((base.width * w.width) / 5, 1, giant ? 120 : 10)
      let gap = (100 - w.rh) * 0.038
      if (!giant) {
        const dew = 1 / (1 / w.temp - (8.31446 / 8519) * Math.log(Math.max(1, w.rh) / 100))
        gap = 0.77 * (w.temp - dew)
      }
      w.cover = w.rh < minRH ? 0 : clamp(((giant ? force : w.lift) - gap) * 1.4)
      w.tower = clamp(force * 0.4 - w.shear * 0.05)
      return w
    },
    params({ rh, temp, lift, lapse, cap, width, shear, bearing }) {
      return { ...defaults, ...base, heat: 0, rh, temp, lift, lapse, cap, width, shear, bearing }
    },
  }
}

// Explicit artistic prior, independent of how many times a frame is sampled.
export function vary(p, seed) {
  const rng = stream(seed ^ 0x740aca53)
  const gas = Object.hasOwn(decks, p.medium)
  const single = rng() < 0.05
  const polygon = gas && rng() < 0.24
  const storm = stream(seed ^ 0x89dc3b)
  const rings = gas && (p.radiusKm / p.dayHours > 3000 ? storm() < 0.85 : storm() < 0.45)
  const trades = !gas && p.medium !== 'none' && storm() < clamp(p.radiusKm / (p.dayHours * 330), 0.1, 0.9)
  const systems = rng() < 0.75 ? 'paired' : rng() < 0.5 ? 'cyclones' : 'highs'
  const next = {
    ...p,
    seed,
    jets: gas ? (single ? 'single' : rings ? 'rings' : 'alternating') : trades ? 'trades' : 'classic',
    counterflow: (8 + Math.floor(storm() * 22)) / 20,
    systems: p.cyclone && systems === 'highs' ? 'paired' : systems,
    ringExchange: (2 + Math.floor(storm() * 17)) / 20,
    ovalRate: ((storm() < 0.18 ? -1 : 1) * (4 + Math.floor(storm() * 13))) / 2,
    spin: ((gas ? 10 : 40) + Math.floor(storm() * 26)) / 100,
    drift: (5 + Math.floor(storm() * 21)) / 20,
    inflow: ((gas ? 3 : 9) + Math.floor(storm() * 17)) / 20,
    eyePct: (5 + Math.floor(storm() * 12)) / 20,
    wallPct: (10 + Math.floor(storm() * 13)) / 20,
    dropPct: (25 + Math.floor(storm() * 76)) / 10,
    arms: storm() < 0.85 ? 0 : 1 + Math.floor(storm() * 6),
    exchange: Math.round(rng() * (gas ? 6 : 20)) / 20,
    bands: gas ? 2 + Math.floor(17 * rng()) / 4 : 0.75 + Math.floor(6 * rng()) / 4,
    eddies: 4 + Math.floor(rng() * 20),
    jet: (rng() < 0.2 ? -1 : 1) * ((5 + Math.floor(15 * rng())) / 10),
    polar: Math.round((gas ? 0.4 : 0) * 10 + 10 * rng()) / 10,
    lobes: polygon ? 4 + Math.floor(5 * rng()) : 0,
    crown: gas && !polygon && rng() < 0.4 ? 4 + Math.floor(5 * rng()) : 0,
    vortexCore: rng() < 0.4 ? (6 + Math.floor(10 * rng())) / 20 : 1,
  }
  // Intensifying an individual low is opt-in. Keep the chosen slot a low.
  if (p.cyclone) {
    next.eddies = Math.max(p.cyclone, next.eddies)
    if ((p.cyclone - 1) % 4 >= 2) next.systems = 'cyclones'
  }
  return next
}

// Draw around family defaults, never around the previous random result.
// Preserve the comparison, camera, time and surface masks selected by the user.
export function varyPlanet(p, seed) {
  const rng = stream(seed ^ 0x6c0037)
  const integer = (lo, hi) => lo + Math.floor(rng() * (hi - lo + 1))
  const { medium } = p
  const base = planetDefaults(medium)
  const limits = planetLimits(medium)
  function column(key) {
    const { min, max, step } = limits[key]
    const target = base[key] * (0.72 + 0.56 * rng())
    return +clamp(min + Math.round((target - min) / step) * step, min, max).toFixed(2)
  }
  const size = {
    water: 6371,
    methane: 2575,
    none: 1737,
    jovian: 69911,
    saturn: 58232,
    uranus: 25362,
    neptune: 24622,
  }[medium]
  const planet = { ...p, seed, radiusKm: Math.round(size * (0.65 + 0.8 * rng())) }
  if (!Object.hasOwn(decks, medium)) {
    planet.landSeed = integer(0, 0xffffffff)
    planet.peakKm = integer(12, 92) / 10
  }
  if (medium === 'none') return planet
  planet.gravity = column('gravity')
  planet.launchHpa = column('launchHpa')
  planet.dayHours = Math.round(base.dayHours * (0.6 + 1.2 * rng()))
  if (Object.hasOwn(decks, medium)) {
    planet.chemistrySeed = integer(0, 0xffffffff)
    planet.bandContrast = integer(
      Math.ceil(base.bandContrast * 0.48),
      Math.min(100, Math.ceil(base.bandContrast * 1.9)),
    )
    planet.cloudTint = integer(38, 95)
    planet.mixing = integer(9, 29) / 20
    planet.ovalChance = integer(15, 65)
    planet.gaps = integer(30, 86)
  }
  return vary(planet, seed)
}

export function experiment(p, inputs = {}) {
  for (const [k, lo, hi] of [
    ['currentPct', 0, 5],
    ['upperMS', -180, 180],
    ['coupling', 0, 1],
    ['layers', 1, 2],
    ['landSeed', 0, 0xffffffff],
    ['peakKm', 0, 10],
    ['coverage', 0, 100],
  ]) {
    if (!Number.isFinite(p[k]) || p[k] < lo || p[k] > hi) throw Error('Invalid ' + k)
  }
  if (!Number.isInteger(p.layers) || !Number.isInteger(p.landSeed))
    throw Error('Expected integer layers and terrain seed')
  const { medium } = p
  p = { ...planetDefaults(medium), ...stormDefaults, ...p }
  const ranges = planetLimits(medium)
  if (!Number.isInteger(p.chemistrySeed) || p.chemistrySeed < 0 || p.chemistrySeed > 0xffffffff)
    throw Error('Invalid chemistry seed')
  if (!Number.isInteger(p.arms) || p.arms < 0 || p.arms > 6) throw Error('Invalid rainband count')
  if (!Number.isInteger(p.cyclone)) throw Error('Expected an integer cyclone slot')
  for (const [key, lo, hi] of [
    ['gravity', ranges.gravity.min, ranges.gravity.max],
    ['launchHpa', ranges.launchHpa.min, ranges.launchHpa.max],
    ['dayHours', 2, 1000],
    ['mixing', 0, 1.5],
    ['bandContrast', 0, 100],
    ['cloudTint', 0, 100],
    ['eyePct', 0.1, 0.9],
    ['wallPct', 0.5, 1.5],
    ['dropPct', 0, 12],
    ['cyclone', 0, 24],
  ])
    if (!Number.isFinite(p[key]) || p[key] < lo || p[key] > hi) throw Error('Invalid ' + key)
  for (const [key, min, max] of [
    ['waveDepth', 1, 100],
    ['shelf', 0, 98],
    ['surfaceWind', 0, 100],
    ['shelter', 0, 100],
    ['swellPct', 0, 100],
  ]) {
    const value = p[key] ?? waveDefaults[key]
    if (!Number.isFinite(value) || value < min || value > max) throw Error('Invalid ' + key)
  }
  if (!Object.hasOwn(media, medium)) throw Error('Unknown atmosphere')
  const giant = Object.hasOwn(decks, medium)
  const reference = { ...columnFor(medium), pressure: p.launchHpa, gravity: p.gravity }
  const base = giant || medium === 'methane' ? reference : null
  if (giant) base.planet = { ...base.planet, radiusKm: p.radiusKm }
  const settings = Object.fromEntries(
    Object.keys({ ...climate, ...circulation }).map((k) => [k, p[k] === undefined ? circulation[k] : p[k]]),
  )
  settings.dayHours = p.dayHours
  if (!giant) settings.ovalChance = 0
  settings.pressure = medium === 'none' ? 0 : medium === 'water' ? p.launchHpa : 1000
  const flow = createFlow(settings)
  const bands = giant ? belts(p, reference) : undefined
  const terrain = giant
    ? null
    : (inputs.terrain ?? geography(p.landSeed, medium === 'none' ? 0 : p.coverage, p.peakKm))
  const source = giant || medium === 'none' ? null : (inputs.source ?? reservoir(medium, reference))
  // Two adjacent weather snapshots, plus two preceding daily wind samples.
  // Cache by absolute tick so seeking, stepping and interpolation agree.
  function interpolate(mode, interval) {
    let a, b
    return (tick) => {
      const step = Math.floor(tick / interval) * interval
      const start = Math.max(0, step - (interval === 1 ? 0 : interval))
      const end = interval === 1 ? Math.min(0xffffffff, step + 1) : step
      const t = (tick - step) / interval
      if (!a || a.tick !== start) a = b?.tick === start ? b : flow(mode, start)
      if (!t || start === end) return a
      if (!b || b.tick !== end) b = flow(mode, end)
      const data = new Float32Array(a.data.length)
      for (let i = 0; i < data.length; i++) data[i] = a.data[i] + t * (b.data[i] - a.data[i])
      return { ...a, data, tick }
    }
  }
  const wind = interpolate(giant ? 'fluid' : p.mode, 1)
  const analytic = interpolate('analytic', 1)
  const daily = interpolate('analytic', 8)
  let past
  function side(raw, mask, driving, winds, shelter = 0) {
    const ground = giant ? { adjust() {} } : surface(raw, mask, terrain, source, driving, p.currentPct)
    const field = { ...raw, belts: bands, medium, terrain, reference, boundary: atmosphere(base, ground) }
    if (settings.pressure) {
      let map
      Object.defineProperty(field, 'stormMap', { get: () => (map ??= storms(field, reference, p)) })
      if (giant && p.ovalChance) field.ovals = field.stormMap.events.filter((e) => e.persistent)
      if (p.cyclone) field.stormAdjust = field.stormMap.adjust
    }
    if (winds && mask !== 'dry' && terrain.wet.some(Boolean)) {
      let waves
      Object.defineProperty(field, 'waves', {
        get: () => (waves ??= waveField(field, winds(), { ...p, shelter })),
      })
    }
    const lower = weather(field)
    if (p.layers === 2 && settings.pressure) field.upper = outflow(field, lower.at, p.upperMS, p.coupling)
    const sites = lower.sites()
    for (const site of sites) shapeCloud(field, site, p.coupling)
    function parcelAt(id, xyz) {
      const site = lower.parcelAt(id, Array.from(xyz))
      shapeCloud(field, site, p.coupling)
      return site
    }
    return { field, sites, parcelAt, count: sites.filter((s) => s.recipe).length }
  }
  return {
    source,
    terrain,
    frame(tick = p.tick) {
      if (!Number.isFinite(tick) || tick < 0 || tick > 0xffffffff) throw Error('Invalid time')
      if (giant) return [side(analytic(tick)), side(wind(tick))]
      const raw = wind(tick)
      const driving = source && p.currentPct ? daily(tick).data : null
      if (!source) return [side(raw, 'flat'), side(raw, 'dry')]
      let samples
      function winds() {
        if (p.swellPct === 0 || p.surfaceWind === 0) return []
        past ??= history(createFlow(settings), p.mode)
        return (samples ??= past(tick))
      }
      return [side(raw, p.left, driving, winds), side(raw, p.right, driving, winds, p.shelter)]
    },
  }
}
