import assert from 'node:assert/strict'
import { stride } from './field.js'
import { compose, link } from './coupling.js'
import { bake, size } from './bezier.js'
import { packet, ply } from './export.js'

export const fieldOptions = {
  seed: 1729,
  count: 512,
  outer: true,
  kernel: 'bezier',
  mix: 0.72,
  gradient: 0.55,
  bend: 1,
  reach: 1,
  exposure: 1,
  power: 1,
  opacity: 1,
  solo: 0,
}

export function checkCurves(field, p, entry, study) {
  const original = field.rows.slice()
  const n = original.length / stride
  assert.equal(field.sweeps.length, n * size)
  assert.equal(field.links.length, n * 4)
  assert.ok(field.sweeps.every(Number.isFinite))
  const sum = (f) => {
    let weight = 0
    for (let i = 9; i < f.rows.length; i += stride) weight += f.rows[i]
    return weight
  }
  const total = sum(field)
  const data = packet(field, p, entry, study)
  assert.ok(data.bezier.curves.some((c) => c[14] > 0 && c[14] < 1))
  const classic = link(field, { ...p, kernel: 'classic' })
  assert.deepEqual(bake(compose(classic)).rows, original)
  for (const mix of [0, 0.72, 1]) {
    const linked = link(field, { ...p, mix })
    const blended = compose(linked)
    const baked = bake(blended)
    assert.ok(baked.rows.every(Number.isFinite))
    assert.ok(Math.abs(sum(baked) / total - 1) < 1e-6)
    if (!mix) assert.deepEqual(baked.rows, original)
    else assert.ok(baked.rows.length > original.length)
  }
  assert.deepEqual(field.rows, original)
  const flat = bake(compose(field))
  const bytes = ply(flat, p)
  const header = new TextDecoder().decode(bytes.subarray(0, 550))
  assert.ok(header.includes('element vertex ' + flat.rows.length / stride + '\n'))
  const view = new DataView(bytes.buffer)
  for (let i = header.indexOf('end_header\n') + 11; i < bytes.length; i += 4)
    assert.ok(Number.isFinite(view.getFloat32(i, true)))
}
