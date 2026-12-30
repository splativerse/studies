import { soundingStep, heightKm } from './decks.js'
import { launchLayer } from './source.js'
import { atmosphere, medium, heating, K } from './parcel.js'
import { planetFor, proportions, validatePlanet } from './gases.js'

export function bulk(p, layers = null) {
  const planet = planetFor(p)
  validatePlanet(planet)
  const gas = medium(p),
    env = atmosphere(p, layers)
  const T = p.liquid === 'methane' ? p.temp : p.temp + K
  const pressure = p.pressure * 100
  const vapor = (gas.saturation(T) * p.rh) / 100 / pressure
  const dryMolar = 8314.462618 / gas.Rd
  const molar = dryMolar * (1 - vapor + vapor * gas.epsilon)
  const fraction = (vapor * gas.epsilon) / (1 - vapor + vapor * gas.epsilon)
  const cp = gas.cp * (1 - fraction) + fraction * (p.liquid === 'methane' ? 2070 : 1850)
  const density = env.density(pressure, 0)
  let air = pressure,
    weighted = 0
  const dz = soundingStep(p) * 1000
  for (let i = 0; i < 160; i++) {
    const h = (i + 0.5) * dz,
      next = env.next(air, h, dz)
    weighted += (air - next) * env.temp(h)
    air = next
  }
  const source = launchLayer(p, density)
  const radius = planet.radiusKm * 1000
  const column = pressure / p.gravity
  const absorbed = (planet.irradiance * (1 - planet.bond / 100)) / 4
  return {
    planet,
    dryMoleFractions: proportions(p),
    dryMolar,
    molar,
    vapor,
    density,
    cp,
    dryCp: gas.cp,
    dryCv: gas.cp - gas.Rd,
    dryGamma: gas.cp / (gas.cp - gas.Rd),
    lapse: (p.gravity * 1000) / gas.cp,
    height: pressure / (density * p.gravity),
    column,
    airMass: column * 4 * Math.PI * radius ** 2,
    planetMass: (p.gravity * radius ** 2) / 6.6743e-11,
    heatCapacity: column * cp,
    windowKm: heightKm(p),
    meanT: weighted / (pressure - air),
    sampleFraction: 1 - air / pressure,
    absorbed,
    equilibrium: (absorbed / 5.670374419e-8) ** 0.25,
    source,
    launchHeating: (heating(p).total * 900) / (source.massKgM2 * gas.cp),
  }
}
