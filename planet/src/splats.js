// Unlit local samples for Ray. A parcel and a flight tile are alternative
// representations of the same weather. Never add both to one optical path.
import { cloud, overhead } from '../../atmos/src/volume.js'
import { freeFit, reconstruct } from '../../atmos/src/gaussian.js'
import { deckScene } from './deck.js'
import { zipSync, strToU8 } from 'three/addons/libs/fflate.module.js'

export function flightVolumes(planet, p, n) {
  const scene = deckScene(planet, p)
  const volumes = {}
  for (const upper of [false, true]) {
    if (upper && !planet.field.upper) continue
    const step = [48000 / n, (upper ? 2400 : 16000) / n, 48000 / n]
    const origin = [-24000, upper ? 11800 : -6000, -24000]
    const sigma = new Float32Array(n ** 3)
    // Spread the thin upper sheet over a 300 m vertical standard deviation.
    const profile = Array.from({ length: n }, (_, i) =>
      Math.exp(-0.5 * (((i + 0.5 - n / 2) * step[1]) / 300) ** 2),
    )
    const total = profile.reduce((a, b) => a + b) * step[1]
    for (let z = 0; z < n; z++)
      for (let x = 0; x < n; x++) {
        const X = (origin[0] + (x + 0.5) * step[0]) / 1000 + scene.offsetX
        const Z = (origin[2] + (z + 0.5) * step[2]) / 1000 + scene.offsetZ
        const depth = upper ? -Math.log1p(-0.84 * scene.wisps(X, Z)) : 0
        for (let y = 0; y < n; y++) {
          const h = (origin[1] + (y + 0.5) * step[1]) / 1000
          sigma[x + n * (y + n * z)] = upper ? (depth * profile[y]) / total : 0.00235 * scene.density(X, h, Z)
        }
      }
    volumes[upper ? 'upper' : 'middle'] = { n, seed: scene.site.seed, origin, step, sigma }
  }
  return volumes
}

export function fitVolume(volume, coarse = false) {
  const fit = freeFit(volume, coarse)
  const raw = overhead(volume),
    fitted = overhead(reconstruct(volume, fit))
  let error = 0,
    gaps = 0,
    lost = 0
  for (let i = 0; i < raw.length; i++) {
    const a = Math.exp(-raw[i]),
      b = Math.exp(-fitted[i])
    error += Math.abs(a - b)
    if (a > 0.8) {
      gaps++
      if (b <= 0.8) lost++
    }
  }
  // Existing volume.comp uses 24 header floats followed by 10 per kernel.
  const { n, origin, step } = volume
  const input = new Float32Array(24 + fit.rows.length)
  input.set([0, n, ...origin, ...step])
  input.set(fit.rows, 24)
  const stats = {
    n,
    origin,
    step,
    count: fit.count,
    transmissionMAE: error / raw.length,
    gaps,
    lost,
    groups: fit.count ? [Math.ceil(fit.count / 64), Math.ceil(n ** 3 / 64)] : [],
  }
  return { input, stats }
}
export function splatPacket(planet, p) {
  const site = planet.sites[p.site]
  const flight = p.layer === 'deck'
  const volumes = flight ? flightVolumes(planet, p, 64) : { parcel: cloud(site.seed, site.recipe.params, 96) }
  const files = {},
    parts = {}
  for (const [name, v] of Object.entries(volumes)) {
    const { input, stats } = fitVolume(v)
    const bytes = new DataView(new ArrayBuffer(input.byteLength))
    for (let i = 0; i < input.length; i++) bytes.setFloat32(i * 4, input[i], true)
    files[name + '.bin'] = new Uint8Array(bytes.buffer)
    parts[name] = stats
  }
  const manifest = {
    tool: 'Planet Lab splats',
    version: 1,
    params: p,
    id: site.id,
    seed: site.seed,
    xyz: site.xyz,
    reference: flight ? 'middle deck, flight path' : 'parcel launch',
    groundM: site.local.heightKm === undefined ? null : 1000 * site.local.heightKm,
    kernel: 'volume.comp',
    headerFloats: 24,
    space: 'east, up, south in metres',
    rows: ['x', 'y', 'z', 'Cxx', 'Cxy', 'Cxz', 'Cyy', 'Cyz', 'Czz', 'integratedExtinctionM2'],
    parts,
  }
  files['manifest.json'] = strToU8(JSON.stringify(manifest, null, 2))
  return zipSync(files, { level: 1, mtime: new Date(2020, 0, 1) })
}
