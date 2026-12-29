import test from 'node:test'
import assert from 'node:assert/strict'
import { stride, integral } from './field.js'
import { ply, packet, factors } from './export.js'
export const base = {
  seed: 1729,
  count: 2000,
  spread: 1,
  structure: 1,
  opacity: 1,
  power: 1,
  exposure: 1,
  solo: 0,
}
export function check(name, catalog, generate) {
  test('all generated fields reproduce and keep a positive definite covariance', () => {
    for (const id in catalog) {
      const params = { ...base, id }
      const field = generate(params),
        a = field.rows
      assert.deepEqual(field, generate(params))
      assert.equal(a.length, (base.count + field.lights.length * 3) * stride)
      assert(a.every(Number.isFinite))
      for (let j = 0; j < a.length; j += stride) {
        const [A, B, C, D, E, F, W] = a.subarray(j + 3, j + 10)
        assert(
          A > 0 &&
            A * D > B * B &&
            A * (D * F - E * E) - B * (B * F - E * C) + C * (B * E - D * C) > 0 &&
            W > 0,
        )
        if ((j / stride) % 17) continue
        const {
          v,
          k,
          rotation: [w, x, y, z],
        } = factors(a, j)
        assert(v > 0)
        assert(Math.abs(Math.hypot(w, x, y, z) - 1) < 1e-6)
        const u = 1 - 2 * (y * y + z * z),
          l = 2 * (x * y + z * w),
          m = 2 * (x * z - y * w)
        const restored = [v + k * u * u, k * u * l, k * u * m, v + k * l * l, k * l * m, v + k * m * m]
        restored.forEach((n, i) => assert(Math.abs(a[j + 3 + i] - n) < 1e-5 * (A + D + F)))
      }
    }
  })
  test('raw field stores scene scale and all Gaussian channels, PLY has the declared stride', () => {
    const id = Object.keys(catalog)[0],
      p = { ...base, id }
    const field = generate(p),
      raw = packet(field, p, catalog[id], name)
    assert.equal(raw.coordinates.unitsPerCoordinate, catalog[id][1] / 2)
    assert.equal(raw.schema.length, stride)
    assert.equal(raw.rows.flat().length, field.rows.length)
    const data = ply(field, p),
      header = new TextDecoder().decode(data.subarray(0, 650))
    const at = header.indexOf('end_header\n') + 11
    assert(header.includes('element vertex ' + raw.rows.length + '\n'))
    assert.equal(data.length - at, raw.rows.length * 68)
    const reader = new DataView(data.buffer)
    for (let i = at; i < data.length; i += 4) assert(Number.isFinite(reader.getFloat32(i, true)))
  })
  test('optical depth is the normalized line integral over the finite segment', () => {
    const q = { pos: [0, 0, 0], sigma: 0.1, weight: 0.3 }
    const full = integral([-1, 0, 0], [1, 0, 0], 2, q)
    assert(Math.abs(full - 0.3 / (2 * Math.PI * 0.01)) < 1e-6)
    assert(Math.abs(integral([0, 0, 0], [1, 0, 0], 1, q) * 2 - full) < 1e-6)
    assert.equal(integral([1, 0, 0], [1, 0, 0], 2, q), 0)
  })
}
