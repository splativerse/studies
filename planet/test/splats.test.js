import { overhead } from '../../atmos/src/volume.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { unzipSync, strFromU8 } from 'three/addons/libs/fflate.module.js'
import { experiment, preset } from '../src/model.js'
import { splatPacket, flightVolumes, fitVolume } from '../src/splats.js'

test('the middle and upper volumes are unlit and preserve integrated extinction', () => {
  const p = { ...preset('Narrow jets'), layer: 'deck', gaps: 72, flight: 5 }
  const b = experiment(p).frame()[1]
  const ref = flightVolumes(b, p, 32)
  const other = flightVolumes(
    b,
    { ...p, elevation: 15, lightning: 'on', exposure: 6, heading: 134, pitch: 55 },
    32,
  )
  assert.deepEqual(ref, other)
  for (const v of Object.values(ref)) {
    const { input, stats } = fitVolume(v)
    const mass = v.sigma.reduce((a, b) => a + b) * v.step.reduce((a, b) => a * b)
    let fitted = 0
    for (let i = 33; i < input.length; i += 10) fitted += input[i]
    assert.ok(mass > 0 && Math.abs(1 - fitted / mass) < 1e-5)
    assert.ok(stats.transmissionMAE < 0.1)
    assert.ok(stats.lost < stats.gaps * 0.3)
  }
})
test('the selected parcel downloads as volume.comp input with no baked illumination', () => {
  const p = preset('Mixed coast'),
    planet = experiment(p).frame()[1]
  const files = unzipSync(splatPacket(planet, p))
  const {
    parts: { parcel },
    id,
  } = JSON.parse(strFromU8(files['manifest.json']))
  const input = files['parcel.bin']
  assert.equal(id, 152)
  assert.equal(input.byteLength, 4 * (24 + 10 * parcel.count))
  assert.equal(new DataView(input.buffer, input.byteOffset).getFloat32(4, true), 96)
  assert.ok(parcel.transmissionMAE < 0.02)
})

test('a faint ice giant keeps the same openings below the upper veil at every band contrast', () => {
  const p = { ...preset('Fast jets'), layer: 'deck' }
  function volumes(bandContrast) {
    const q = { ...p, bandContrast }
    return flightVolumes(experiment(q).frame()[1], q, 64)
  }
  const reference = volumes(p.bandContrast)
  assert.deepEqual(volumes(0), reference)
  assert.deepEqual(volumes(100), reference)
  const upper = overhead(reference.upper),
    middle = overhead(reference.middle)
  assert.ok(middle.some((tau, i) => tau < 0.1 && upper[i] > 0.1))
  assert.ok(middle.some((tau) => tau > 1))
})
