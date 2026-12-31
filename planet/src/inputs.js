import { reliefDetail } from './detail.js'
import { geology } from './geology.js'
import { blank, specimen } from '../../orbis/src/classification.js'
import { worldSampler } from '../../orbis/src/world.js'
import { environment, climate } from '../../hydros/src/climate.js'
import { liquidProps, preset } from '../../hydros/src/model.js'
import { gridPoint, width, height } from '../../atmos/src/flow.js'

// Sample the coastline once. Neither sea temperature nor wind moves the shore.
export function geography(seed, coverage, peakKm) {
  const sample = worldSampler(specimen({ ...blank, coverage }), seed)
  const wet = new Uint8Array(width * height),
    heightKm = new Float32Array(wet.length)
  for (let i = 0; i < wet.length; i++) {
    const point = sample(...gridPoint(i))
    wet[i] = +point.wet
    if (!point.wet) heightKm[i] = peakKm * Math.min(1, Math.max(0.03, 0.17 + (point.relief - 1) * 80))
  }
  return { wet, heightKm, sample }
}

// Independent Hydros columns, with identical initial air and wind per species.
export function liquidBoundary(fluid, reference) {
  // Transfer departures from the nominal Atmos column. Keep the original
  // Hydros reference values (101.3 kPa for water, 1.352 m/s² for methane).
  const cold = fluid === 'methane'
  return {
    gravity: cold ? 1.352 * ((reference?.gravity ?? 1.35) / 1.35) : (reference?.gravity ?? 9.81),
    pressure: cold ? (reference?.pressure ?? 1470) / 10 : 101.3 * ((reference?.pressure ?? 1000) / 1000),
  }
}
export function reservoir(fluid, reference) {
  const temps = fluid === 'methane' ? [99, 92, 90.69] : [301, 279, 273.15]
  const base = {
    ...preset('Wind fetch'),
    ...liquidProps(fluid),
    ...climate(fluid),
    ...liquidBoundary(fluid, reference),
    humidity: 30,
  }
  const result = {}
  for (const [i, name] of ['warm', 'cold', 'ice'].entries()) {
    const e = environment({ ...base, startT: temps[i], initialIce: i === 2 ? 100 : 0 })
    const available = Math.max(0, e.evaporation)
    const capacity = e.history[0].vapor / 0.3
    result[name] = {
      species: e.material,
      tempK: e.T,
      ice: e.cover,
      frozen: e.frozen,
      evapKgM2: e.evaporation,
      supply: ((1 - e.cover) * available) / (0.55 * capacity + available),
    }
  }
  return result
}

// Project the same body-fixed geology used by the tile source to the
// lower-resolution Atmos grid. Climate never changes the crust seed.
export function plateGeography(p) {
  const layers = geology(p)
  const wet = new Uint8Array(width * height),
    heightKm = new Float32Array(wet.length)
  // Resolve the coarse Atmos boundary before applying local relief.
  for (let i = 0; i < wet.length; i++) {
    const [x, y, z] = gridPoint(i)
    const { height } = layers.sample([z, y, x])
    wet[i] = +(height <= 0)
    heightKm[i] = Math.max(0, height / 1000)
  }
  if (p.detailPct && p.peakKm) {
    const broad = layers.sample
    const detail = reliefDetail(p)
    layers.sample = (up, footprint) => {
      const g = broad(up)
      const height = detail(up, g, footprint)
      g.detailM = height - g.height
      g.height = height
      return g
    }
  }
  function sample(x, y, z, footprint = 0) {
    const s = layers.sample([z, y, x], footprint)
    const wet = s.height <= 0
    const heightKm = wet ? 0 : s.height / 1000
    return {
      wet,
      heightKm,
      heightM: s.height,
      geology: s,
      texture: 0.45 * s.regional + 0.42 * s.grain + 0.19 * s.age,
      rgb: [120 + heightKm * 14, 108 + heightKm * 13, 98 + heightKm * 11],
    }
  }
  return { sample, wet, heightKm, layers }
}
