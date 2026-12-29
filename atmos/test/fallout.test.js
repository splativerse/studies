import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cloud } from '../src/volume.js'
import { defaults, titan } from '../src/model.js'
import { fallout, speed } from '../src/fallout.js'
import { packet } from '../src/packet.js'
import { fit } from '../src/gaussian.js'
import { unzipSync } from 'three/addons/libs/fflate.module.js'
const sample = (p) => cloud(1729, { ...defaults, ...p }, 48)
const rain = sample({ temp: 29, rh: 94, lift: 3, lapse: 8, solar: 30 })
test('fallout, suspension, vapor and retained condensate close the original inventory', () => {
  for (const v of [
    rain,
    sample({ lift: 0 }),
    sample(titan),
    sample({ ...titan, temp: 100, rh: 100, lift: 4 }),
  ]) {
    for (const d of [0.2, 1.5, 4]) {
      const { event: e, ground } = fallout(v, d, 0.2)
      const arrived = e.liquidKgM2 + e.solidKgM2
      assert.ok(Math.abs(e.initial - e.remaining - e.suspended - e.vapor - arrived) < 1e-9)
      assert.ok(Math.abs(ground.reduce((x, y) => x + y, 0) / ground.length - arrived) < 1e-6)
      assert.ok(e.impactJm2 >= 0 && e.remaining >= 0)
    }
  }
  assert.equal(fallout(sample({ lift: 0 })).event.formed, 0)
  assert.throws(() => fallout(rain, 0))
})
test('small drops evaporate more, an updraft can hold precipitation, snow survives in cold air', () => {
  const small = fallout(rain, 0.2).event,
    big = fallout(rain, 2).event
  assert.ok(big.liquidKgM2 > small.liquidKgM2 && small.vapor > big.vapor)
  assert.ok(fallout({ ...rain, vertical: 4 }, 0.2).event.suspended > 0)
  assert.ok(fallout(sample({ temp: -5, rh: 99, lift: 4 }), 1.5, 0.2).event.solidKgM2 > 0)
  assert.ok(speed(0.001, 1000, 1.2, 9.81, 1.8e-5) > speed(0.001, 1000, 1.2, 3, 1.8e-5))
})
test('methane can form, evaporate completely or arrive at the lower boundary', () => {
  const dry = fallout(sample(titan), 0.2, 0.2).event
  assert.ok(dry.formed > 0 && dry.liquidKgM2 === 0)
  const wet = fallout(sample({ ...titan, temp: 100, rh: 100, lift: 4 })).event
  assert.ok(wet.liquidKgM2 > 0 && wet.material === 'CH4')
})
test('the packet uses the source rather than the fitted field for precipitation', async () => {
  const files = unzipSync(await packet(rain, fit(rain, 8), undefined, 16))
  const result = JSON.parse(new TextDecoder().decode(files['precipitation.json']))
  assert.equal(result.liquidKgM2, fallout(rain).event.liquidKgM2)
})
