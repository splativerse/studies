import { section } from '../../atlas/section.js'
import { clamp, blend } from '../../atlas/paint.js'
import { materials } from './interior.js'

export function crossSection({ opening, rows, focus }, n, size) {
  const project = section(opening)
  const faces = rows.map((row) => {
    const hex = materials[row.id][2]
    return { ...row, rgb: hex.match(/[a-f0-9]{2}/gi).map((t) => parseInt(t, 16)) }
  })
  return (u, v) => {
    const point = project(u, v)
    if (!point) return null
    const { a, y, r } = point
    const layer = faces.find((row) => r <= row.outer)
    const { inner, outer, id, rgb } = layer
    const f = (r - inner) / (outer - inner)
    const x = a < 0 ? -a : a
    const rock = id === 'rock' || id === 'mantle',
      grain = id === 'mixed',
      fluid = id === 'fluid' || id === 'gas' || id === 'deep'
    const wide = n(6 * a, 7 * y, r * 3)
    const fine = n(20 * a + 2 * wide, 24 * y - 2 * wide, 6 * r)
    const dust = n(132 * a, 132 * y, 13)
    const clouds = n(12 * a + wide, 27 * r + 3 * wide, 4 * y + fine)
    const vein = 0.5 + 0.5 * Math.sin(r * 74 + wide * 9 + fine * 2)
    const texture = fluid
      ? clouds * 0.28 + 0.08 * vein
      : grain
        ? 0.4 * fine + 0.34 * dust
        : 0.23 * wide + 0.17 * fine + 0.12 * vein
    let color = rgb
    if (rock) color = blend(rgb, [255, 181, 49], clamp(0.7 - f + 0.34 * wide + 0.36 * fine))
    if (id === 'metal') color = blend(rgb, [255, 252, 205], 1 - f)
    if (id === 'ice') color = blend(rgb, [40, 115, 180], clamp(0.7 - 0.86 * f + 0.44 * wide))
    const crease = (1 - opening / 180) * Math.exp(-14 * x)
    const light = (1 - 0.53 * crease) * (a < 0 ? 1 - 0.79 * (1 - opening / 180) : 1)
    const edge = Math.min(outer - r, r - inner)
    const rim = grain ? 0 : 0.5 * Math.exp(-Math.abs(outer - r) * size * 0.43)
    const lit = light * (1.03 + texture + 0.09 * dust - 0.28 * f - 0.14 * y) + rim
    const selected = focus === id
    const dim = focus && !selected ? 0.48 : 1
    return color.map((ch) => dim * (ch * lit + (selected && edge < 3 / size ? 95 : 0)))
  }
}
