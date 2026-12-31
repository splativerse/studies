import { decks, windows, retentions, frozen, heightKm } from './decks.js'
import { pressureFed } from './source.js'
import { proportions, gases, validatePlanet } from './gases.js'
const field = (label, unit, min, max, step, hint) => ({ label, unit, min, max, step, hint })
const fields = {
  rh: field('Humidity', '%', 35, 100, 1, 'Relative humidity at the starting level'),
  temp: field('Temperature', ' °C', -5, 38, 1, 'Ambient temperature at the starting level'),
  pressure: field('Pressure', ' hPa', 500, 2000, 5, 'Absolute pressure at the starting level'),
  lift: field(
    'Forced lift',
    ' km',
    0,
    4,
    0.05,
    'Height the parcel is forced to reach before buoyancy takes over',
  ),
  lapse: field('Lapse rate', ' K/km', 3, 9.5, 0.1, 'Ambient cooling per kilometre below the inversion'),
  cap: field('Inversion base', ' km', 1, 11, 0.1, 'Height where the environment starts warming'),
  gravity: field('Gravity', ' m/s²', 3, 18, 0.01, 'Surface gravitational acceleration'),
  shear: field('Wind shear', ' m/s/km', -8, 8, 0.25, 'Horizontal wind gradient used to tilt the cloud'),
  radius: field('Drop radius', ' µm', 5, 25, 1, 'Liquid droplet effective radius for optical extinction'),
  width: field('Lift width', ' km', 1, 10, 0.25, 'Horizontal diameter of the lifting region'),
  sun: field('Sun elevation', '°', 4, 86, 1, 'Directional light height above the local horizon'),
  mix: field('CO₂ in dry air', ' mol%', 0, 90, 1, 'Replace part of the dry air with carbon dioxide'),
  flux: field('Stellar flux', ' W/m²', 0, 2400, 5, 'Direct beam normal to the rays at cloud level'),
  heat: field(
    'Other heat',
    ' W/m²',
    0,
    600,
    5,
    'Additional sensible heat flux into a 250 m launch layer for 15 minutes',
  ),
  exposure: field(
    'Camera exposure',
    ' EV',
    -3,
    8,
    0.25,
    'Exposure compensation in stops for the preview and exported images',
  ),
  vertical: field('Vertical wind', ' m/s', -4, 4, 0.1, 'Signed imposed vertical speed over 10 minutes'),
  bearing: field('Wind toward', '°', 0, 360, 5, 'Clockwise from east on the system map'),
  solar: field(
    'Sensible share',
    '%',
    0,
    80,
    1,
    'Share of absorbed direct sunlight transferred to the launch layer',
  ),
  albedo: field('Surface albedo', '%', 0, 100, 1, 'Fraction of incoming sunlight reflected by the surface'),
  texture: field('Turbulence', '', 0, 100, 1, 'Visual perturbation of the cloud boundary'),
}
const methaneFields = {
  ...fields,
  rh: field('Humidity', '%', 55, 100, 1, 'Relative humidity over liquid methane at launch'),
  temp: field('Temperature', ' K', 92, 101, 0.1, 'Ambient temperature at the starting level'),
  pressure: field('Pressure', ' hPa', 1350, 3000, 5, 'Absolute pressure at the starting level'),
  gravity: field('Gravity', ' m/s²', 1, 4, 0.01, 'Surface gravitational acceleration'),
  lapse: field('Lapse rate', ' K/km', 0.3, 2, 0.05, 'Cooling with height below the inversion'),
  mix: field('Argon in N₂', ' mol%', 0, 30, 1, 'Replace part of the dry nitrogen with argon'),
  heat: field('Other heat', ' W/m²', 0, 35, 0.5, 'Sensible heat into a 250 m layer for 15 minutes'),
  flux: field('Stellar flux', ' W/m²', 0, 45, 0.5, 'Direct beam normal to the rays at cloud level'),
}
const giantFields = {
  ...fields,
  pressure: field('Pressure', ' hPa', 4000, 12000, 100, 'Absolute pressure at the starting level'),
  gravity: field('Gravity', ' m/s²', 10, 35, 0.1, 'Local gravity'),
  lapse: field('Lapse rate', ' K/km', 0.5, 3, 0.05, 'Local lapse rate'),
  mix: field('Helium in H₂', ' mol%', 5, 30, 1, 'Dry carrier gas composition'),
}
export function controlsFor(p) {
  let base = p.carrier === 'hydrogen' ? giantFields : p.liquid === 'methane' ? methaneFields : fields
  if (p.deck) {
    const ice = frozen(p)
    const max = decks[p.deck].band[1] * 1000
    const km = heightKm(p)
    base = {
      ...giantFields,
      pressure: field(
        'Launch pressure',
        ' hPa',
        ice ? 500 : Math.max(1000, decks[p.deck].band[0] * 1000 + 100),
        max,
        ice ? 10 : 100,
        'Pressure at the bottom of the column',
      ),
      gravity: field('Gravity', ' m/s²', 5, 35, 0.1, 'Local gravitational acceleration'),
      ...(ice
        ? {
            radius: field('Ice radius', ' µm', 5, 25, 1, 'Effective radius of methane ice particles'),
            rh: field('Humidity', '%', 35, 100, 1, 'Relative humidity over solid methane'),
          }
        : {}),
      temp: ice ? field('Temperature', ' K', 70, 89, 0.1, 'Methane frost source') : giantFields.temp,
      lapse: field('Lapse rate', ' K/km', 0.1, 3, 0.05, 'Cooling per kilometre'),
      cap: field('Inversion base', ' km', 1, km, 0.5, 'Height of the thermal inversion'),
      lift: field('Forced lift', ' km', 0, Math.min(km, 120), 0.25, 'Imposed displacement within this layer'),
      width: field('Lift width', ' km', 1, 120, 0.5, 'Horizontal diameter of the source region'),
      heat: field('Heat from below', ' W/m²', 0, 50, 0.5, 'Heat entering the lower boundary'),
      flux: field('Stellar flux', ' W/m²', 0, 2400, 0.1, 'Local incident radiation'),
      exposure: field('Camera exposure', ' EV', -3, 12, 0.25, 'Preview exposure in stops'),
    }
  }
  if (pressureFed(p))
    base = {
      ...base,
      pressure: {
        ...base.pressure,
        label: 'Launch pressure',
        hint: 'Pressure at the lower boundary of the sounding',
      },
      gravity: { ...base.gravity, hint: 'Local gravitational acceleration' },
      heat: {
        ...base.heat,
        label: 'Heat from below',
        hint: 'Flux deposited in the source layer for 15 minutes',
      },
      albedo: {
        ...base.albedo,
        label: 'Layer reflectance',
        hint: 'Fraction of incident sunlight reflected by the layer',
      },
    }
  if (!p.blend) return base
  return {
    ...base,
    mix: field(
      gases[p.blend.gas][1] + ' in dry mix',
      ' mol%',
      0,
      100,
      0.01,
      'The other dry species retain their relative proportions',
    ),
  }
}
export const keys = Object.keys(fields)
export const defaults = {
  liquid: 'water',
  exposure: 0,
  mix: 0,
  flux: 1000,
  heat: 0,
  vertical: 0,
  bearing: 0,
  solar: 0,
  albedo: 20,
  temp: 24,
  rh: 80,
  pressure: 1000,
  lift: 1.75,
  lapse: 7.5,
  cap: 5,
  gravity: 9.81,
  shear: 1,
  radius: 12,
  width: 4,
  sun: 42,
  texture: 58,
}
export const titan = {
  liquid: 'methane',
  exposure: 6,
  temp: 94,
  rh: 85,
  mix: 0,
  gravity: 1.35,
  pressure: 1470,
  flux: 14,
  heat: 1,
  lapse: 1.15,
  cap: 3,
  lift: 2.25,
  width: 6,
}
export const giant = {
  carrier: 'hydrogen',
  liquid: 'water',
  temp: 17,
  gravity: 24.8,
  mix: 14,
  pressure: 6000,
  flux: 20,
  exposure: 5,
  rh: 94,
  lift: 3,
  heat: 6,
  lapse: 2.1,
  cap: 10,
  solar: 0,
}
export const studies = {
  'Cloud onset': [{}, ['rh', 'lapse', 'lift']],
  'Capped convection': [{ rh: 82, temp: 28, lapse: 8, lift: 2.1, cap: 3.5 }, ['cap', 'shear', 'lapse']],
  'Marine layer': [
    { rh: 96, temp: 16, lift: 0.65, lapse: 4.5, width: 8, cap: 1.1, texture: 33 },
    ['rh', 'lift', 'width'],
  ],
  'Ridge lift': [{ rh: 69, temp: 12, lift: 2.4, lapse: 5, width: 7, shear: 4 }, ['lift', 'rh', 'shear']],
  'Towering cumulus': [
    { rh: 89, temp: 31, lapse: 8.3, cap: 9, lift: 1.4, width: 3 },
    ['cap', 'width', 'shear'],
  ],
  'Droplet optics': [{ rh: 94, lapse: 4, lift: 0.45, width: 3 }, ['radius', 'rh']],
  'Other gravities': [{ rh: 83, lift: 2.25 }, ['gravity', 'pressure', 'lapse']],
  'Surface convection': [{ lift: 0.2, lapse: 8.2, rh: 78, heat: 230 }, ['heat', 'rh', 'cap']],
  'CO₂ enrichment': [{ mix: 50, pressure: 1500 }, ['mix', 'pressure', 'gravity']],
  'Methane over Titan': [titan, ['rh', 'lapse', 'lift']],
  'Cold atmospheres': [{ ...titan, temp: 98, mix: 12 }, ['mix', 'gravity', 'pressure']],
  'Dry boundary': [{ rh: 38, lift: 0.4 }, ['rh', 'lift']],
}
export function check(seed, p) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295) throw Error('Invalid seed')
  for (const k of ['shapeSeed', 'sizeSeed'])
    if (p?.[k] !== undefined && (!Number.isInteger(p[k]) || p[k] < 0 || p[k] > 4294967295))
      throw Error('Invalid ' + k)
  if (p?.seededSize !== undefined && typeof p.seededSize !== 'boolean') throw Error('Invalid seeded size')
  if (p?.outflow !== undefined) {
    const f = p.outflow
    if (
      !f ||
      ![f.eastM, f.southM, f.spread].every(Number.isFinite) ||
      Math.hypot(f.eastM, f.southM) > 20000 ||
      f.spread < 0 ||
      f.spread > 1
    )
      throw Error('Invalid cloud outflow')
  }
  if (p?.source !== undefined && !['surface', 'pressure'].includes(p.source))
    throw Error('Invalid launch source')
  if (
    p?.feedPercent !== undefined &&
    (!Number.isFinite(p.feedPercent) || p.feedPercent < 1 || p.feedPercent > 10)
  )
    throw Error('Invalid source pressure thickness')
  if (p?.deck !== undefined) {
    if (
      !Object.hasOwn(decks, p.deck) ||
      p.carrier !== 'hydrogen' ||
      p.source !== 'pressure' ||
      p.liquid !== (decks[p.deck].params.liquid ?? 'water')
    )
      throw Error('Invalid cloud deck')
  }
  if (p?.retainedPercent !== undefined && (!p.deck || !retentions.includes(p.retainedPercent)))
    throw Error('Invalid retained condensate')
  if (p?.windowKm !== undefined && (!p.deck || !windows.includes(p.windowKm)))
    throw Error('Invalid vertical window')
  if (p?.carrier !== undefined && (p.carrier !== 'hydrogen' || (p.liquid !== 'water' && !p.deck)))
    throw Error('Invalid carrier')
  if (!['water', 'methane'].includes(p?.liquid)) throw Error('Invalid liquid')
  if (p.blend !== undefined) {
    if (!p.blend) throw Error('Invalid blend')
    proportions(p)
  }
  if (p.planet !== undefined) validatePlanet(p.planet)
  for (const [k, f] of Object.entries(controlsFor(p)))
    if (
      (!['solar', 'albedo', 'vertical', 'bearing'].includes(k) || p[k] !== undefined) &&
      (!Number.isFinite(p[k]) || p[k] < f.min || p[k] > f.max)
    )
      throw Error('Invalid ' + k)
}
export function sample(k, t, p = defaults) {
  if (k === 'bearing') return Math.round(54 * t) * 5
  if (k === 'lift' && !p.deck) return +(0.75 + Math.round(65 * t) * 0.05).toFixed(2)
  const { min, max, step } = controlsFor(p)[k]
  return +(min + Math.round(((max - min) * t) / step) * step).toFixed(2)
}
export const format = (k, v, p = defaults) => +v.toFixed(4) + controlsFor(p)[k].unit
