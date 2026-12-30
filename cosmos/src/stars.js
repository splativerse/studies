import { dwarfs } from '../../atlas/dwarfs.js'
import { random } from '../../atlas/paint.js'
import { stride } from '../../atlas/field.js'

export const stellar = ['arms', 'open', 'disk', 'thick', 'bulge', 'bar', 'globular', 'halo', 'tails']
export function rootKernel(field, p, component, slot, widthKpc) {
  const population = field.populations.find((r) => r.key === component)
  const i = population.start + slot
  const a = field.rows,
    j = i * stride
  const pc = widthKpc * 500
  const center = Array.from(a.subarray(j, j + 3), (v) => v * pc)
  const [w, x, y, z, aspect] = field.nativeShapes.subarray(i * 5, i * 5 + 5)
  const u = [x, y, z]
  // Symmetric square root of C, independent of display filtering.
  const basis = u.map((v, l) => u.map((q, k) => w * pc * ((l === k ? 1 : 0) + (aspect - 1) * v * q)))
  return { center, basis, weight: 1, id: [p.id, p.seed, component, slot].join('/'), component }
}
function offset(node, direction) {
  return node.center.map((x, k) => x + node.basis.reduce((sum, row, j) => sum + row[k] * direction[j], 0))
}
export function child(parent, index) {
  // The eight displacements supply 3/4 of C. The children retain the other quarter.
  const direction = [1, 2, 4].map((bit) => (index & bit ? 1 : -1) * Math.sqrt(0.75))
  return {
    center: offset(parent, direction),
    basis: parent.basis.map((row) => row.map((v) => v / 2)),
    weight: parent.weight / 8,
    id: parent.id + '/' + index,
    component: parent.component,
  }
}
function starAt(node, rank) {
  const id = node.id + '#' + rank
  let seed = 2166136261
  for (let i = 0; i < id.length; i++) seed = Math.imul(seed ^ id.charCodeAt(i), 16777619)
  const rng = random(seed)
  const normal = () => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng())
  const xyzPc = offset(node, [normal(), normal(), normal()])
  const young = node.component === 'arms' || node.component === 'open'
  // Illustrative tracer distribution, biased toward cool stars. Old populations
  // omit short-lived massive dwarfs, and evolved stars are outside this sample.
  const low = young ? 2 : node.component === 'disk' ? 9 : 13
  const i = low + Math.floor((dwarfs.length - low) * rng() ** 0.42)
  const [type, temperatureK, radiusSolar, massSolar] = dwarfs[i]
  return {
    id,
    xyzPc,
    type,
    temperatureK,
    radiusSolar,
    massSolar,
    luminositySolar: radiusSolar ** 2 * (temperatureK / 5772) ** 4,
  }
}
export function resolve(root, path) {
  const ancestry = [root]
  for (const index of path) ancestry.push(child(ancestry.at(-1), +index))
  const node = ancestry.at(-1)
  const leaves = new Map()
  const stars = Array.from({ length: 256 }, (_, i) => {
    const address = i >> (3 * (3 - path.length))
    let parent = node
    for (let d = path.length; d < 3; d++) {
      const octant = (i >> ((d - path.length) * 3)) & 7
      const j = (octant + (d === 2 ? +parent.id.at(-1) : 0)) & 7
      const id = parent.id + '/' + j
      if (!leaves.has(id)) leaves.set(id, child(parent, j))
      parent = leaves.get(id)
    }
    return starAt(parent, address)
  })
  return { ancestry, stars }
}
