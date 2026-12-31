import { depositChannels, precipitationChannels, precipitationGrid } from './deposits.js'
import { width, height, seconds, channels as wind } from '../../atmos/src/flow.js'
import { channels as ground, upperChannels } from './ventus.js'
import { pressureChannels } from './storms.js'
import { waveChannels } from './waves.js'
import { zipSync, strToU8 } from 'three/addons/libs/fflate.module.js'

export function packet(params, pair, source) {
  const files = {},
    grids = {}
  function add(name, channels, data) {
    if (!data) return
    const file = name + '.f32'
    if (files[file]) return file
    const view = new DataView(new ArrayBuffer(data.byteLength))
    for (let i = 0; i < data.length; i++) view.setFloat32(i * 4, data[i], true)
    files[file] = new Uint8Array(view.buffer)
    grids[file] = channels
    return file
  }
  const sides = pair.map(({ field, sites }, i) => {
    const side = i ? 'right' : 'left'
    const waves = params.layer === 'waves' && field.waves
    const map = (params.layer === 'pressure' || params.cyclone) && field.stormMap
    return {
      side,
      deposits: add(side + '-deposits', depositChannels, field.deposits?.data),
      precipitation:
        field.season || (params.layer === 'precipitation' && source)
          ? add(side + '-precipitation', precipitationChannels, precipitationGrid(field))
          : undefined,
      pressure: map ? add(side + '-pressure', pressureChannels, map.data) : undefined,
      pressureModel: map ? { baselineHpa: map.baseline, events: map.events } : undefined,
      waves: waves ? add(side + '-waves', waveChannels, waves.data) : undefined,
      waveModel: waves
        ? {
            wavelengthM: waves.wave,
            periodS: waves.period,
            groupMS: waves.speed,
            airKgM3: waves.air,
            rhoGravity: waves.stiffness,
            shelterPct: waves.shelter,
          }
        : undefined,
      mode: field.mode,
      mask: field.boundary.mask,
      wind: add(field.mode, wind, field.data),
      surface: add(side + '-surface', ground, field.boundary.data),
      upper: add(side + '-upper', upperChannels, field.upper?.data),
      sites: sites.map(({ id, seed, xyz, kind, baseM, topM, tau, veil, local, recipe }) => ({
        id,
        seed,
        xyz,
        groundM: local.heightKm === undefined ? null : 1000 * local.heightKm,
        kind,
        baseM,
        topM,
        tau,
        veil,
        recipe,
      })),
    }
  })
  files['manifest.json'] = strToU8(
    JSON.stringify({
      tool: 'Planet Lab field',
      version: 1,
      params,
      width,
      height,
      seconds,
      source,
      grids,
      sides,
    }),
  )
  return zipSync(files, { level: 1, mtime: new Date(2020, 0, 1) })
}
