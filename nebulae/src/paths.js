import { paths } from '../../atlas/paths.js'
import { cross } from '../../atlas/field.js'

export function shape(field, p) {
  const disk = ['ring', 'disk', 'belt'].includes(p.id)
  const shell = ['planetary', 'hii', 'remnant'].includes(p.id)
  const reservoir = p.id === 'oort'
  // The central light has three compact rows. Knots ride the disk
  // tangent, whereas a gas strand has a diffuse surrounding sheath.
  field.attachment = disk || reservoir || p.id === 'nursery' ? 'knots' : 'sheath'
  return paths(field, p, (i, pos, sigma, axis, k) => {
    if (disk) return { radial: [pos[0] + (p.id === 'belt' ? 0.09 : 0), 0, pos[2]] }
    if (reservoir) {
      // Only extended populations receive a local arc. Inclinations
      // are illustrative and independent of the camera.
      if (i % 4 !== 0) return null
      return { radial: pos, tangent: cross(pos, [Math.cos(i), 0.7, Math.sin(i)]), half: 3 * sigma }
    }
    if (shell) return { bow: -Math.min(0.38, Math.sqrt(5 * k) / Math.max(0.1, 2 * Math.hypot(...pos))) }
    const a = i * 2.399963
    return { normal: [Math.sin(a), Math.sin(a * 0.72), Math.cos(a)], bow: 0.24, skew: 0.21 * Math.sin(i) }
  })
}
