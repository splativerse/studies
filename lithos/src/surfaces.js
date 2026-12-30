import { derive } from './model.js'

function tint(a, b, t) {
  let result = 0
  for (const shift of [0, 8, 16]) {
    const channel = (c) => (c >>> shift) & 255
    result |= Math.round(channel(a) * (1 - t) + channel(b) * t) << shift
  }
  return result
}
export function rockSurfaces(p) {
  const e = derive(p)
  const { material, origin, r, w } = e
  const glossy = ['Glass', 'Water ice', 'Iron nickel'].includes(material)
  const color = (c) => tint(c, w.tint, e.coat)
  const stone = {
    label: material + ' · ' + origin,
    kind: 'stone',
    base: color(r.base),
    pale: color(r.pale),
    dark: color(r.dark),
    metalness: material === 'Iron nickel' ? 0.64 : 0,
    scale: Math.round(29 - 0.21 * p.fabric),
    depth: 0.016 + 0.26 * e.relief,
    grain: r.grain,
    roughness: (glossy ? 0.32 : 0.79) + e.coat * 0.2 - e.roll * 0.13,
    cracks: Math.min(1, 0.52 * e.joint + 0.68 * e.cracks + 0.48 * e.scars),
    pores: e.pores,
    layers: e.layers,
    fold: origin === 'Metamorphism' ? 1.65 : 0.21,
  }
  const aggregate = {
    ...stone,
    label: material + ' · loose grains',
    kind: 'ground',
    grain: 0.84,
    scale: 46,
    layers: 0.07,
    cracks: 0.79,
    depth: 0.019,
    roughness: glossy ? 0.54 : 0.92,
  }
  return p.size < 2 ? [aggregate, stone] : [stone, aggregate]
}
