// Run with node botanist/tree-scale.mjs from the studies checkout.
// Report mature summer geometry in metres, with organ measurements in cm.
import { forms, sites, initial, survey } from './src/model.js'
import { defaults, studies } from '../plantae/src/model.js'
import { bladePoint, grow } from '../plantae/src/grow.js'
import { meshPlant, dispose } from '../plantae/src/mesh.js'

const seeds = [1729, 0, 7, 42, 307, 1009, 7271, 4294967295]
const treeForms = new Set([
  'birch',
  'hardwood',
  'oak',
  'laurel',
  'canopy',
  'seasonal',
  'savanna',
  'bottle',
  'fir',
  'pine',
  'larch',
  'palm',
  'bamboo',
  'cactus',
])
const median = (values) => {
  if (!values.length) return null
  values.sort((a, b) => a - b)
  const half = (values.length - 1) / 2
  return (values[Math.floor(half)] + values[Math.ceil(half)]) / 2
}
function measure(seed, parameters) {
  const plant = grow(seed, parameters)
  const group = meshPlant(plant)
  let bounds
  for (const mesh of group.children) {
    mesh.geometry.computeBoundingBox()
    const box = mesh.geometry.boundingBox
    if (mesh.isInstancedMesh) mesh.computeBoundingBox()
    const actual = mesh.isInstancedMesh ? mesh.boundingBox : box
    if (bounds) bounds.union(actual)
    else bounds = actual.clone()
  }
  const size = bounds.getSize(group.position.clone())
  dispose(group)
  // Length of a representative blade per attachment, excluding the twig.
  const lengths = [],
    widths = []
  for (const [i, leaf] of plant.leaves.entries()) {
    if (leaf.fan?.dry) continue
    if (leaf.fan) {
      lengths.push(100 * leaf.len)
      widths.push(100 * group.userData.fronds[i].span)
      continue
    }
    const point = (t, side) => bladePoint(leaf, t, side, plant.env.submerged)
    lengths.push(100 * (plant.foliage ? leaf.len : leaf.origin.distanceTo(point(1, 0))))
    widths.push(
      100 * (plant.foliage ? leaf.len * plant.foliage.width : point(0.5, 1).distanceTo(point(0.5, -1))),
    )
  }
  // Nut profile extends 1.01 × size below the stalk (excluding the cap).
  const nuts = plant.organs.filter((o) => o.type === 'Nuts').map((o) => 101 * o.size)
  const trunk = plant.axes.find((a) => !a.kind && a.order === 0)
  return {
    height_m: size.y,
    span_m: Math.max(size.x, size.z),
    base_diameter_cm: 200 * trunk.radii[0],
    blades: lengths.length,
    blade_cm: median(lengths),
    width_cm: median(widths),
    nut_cm: median(nuts),
  }
}

const rows = []
function record(study, form, climate, seed, specimenSeed, parameters) {
  const row = measure(specimenSeed, parameters)
  if (!Object.values(row).every((v) => v === null || Number.isFinite(v))) throw Error(form)
  rows.push({ study, form, climate, seed, specimenSeed, ...row })
}
for (const seed of seeds) {
  for (const from of Object.keys(sites)) {
    const sample = survey({ ...initial, seed, from, position: 0, spread: 0 })
    for (const p of sample.plants) {
      if (treeForms.has(p.id)) record('Botanist', p.name, from, seed, p.seed, p.parameters)
    }
  }
  // Include the default small woody plant once for all studies that share it.
  for (const [name, [traits]] of Object.entries(studies)) {
    const p = { ...defaults, ...traits, age: 50, orbit: 90, dieback: 0 }
    if (
      name === 'Growth forms' ||
      (Object.keys(traits).length && p.stature >= 3 && (p.support >= 50 || p.storage > 0))
    )
      record('Plantae', name, '', seed, seed, p)
  }
}
for (const id of treeForms)
  if (!rows.some((r) => r.study === 'Botanist' && r.form === forms[id][0])) throw Error('Missing ' + id)

const format = (value) => (typeof value === 'number' ? +value.toFixed(3) : value)
function csv(data) {
  const keys = Object.keys(data[0])
  console.log(keys.join(','))
  for (const row of data) console.log(keys.map((k) => format(row[k])).join(','))
}
if (process.argv.includes('--samples')) csv(rows)
else {
  const summary = []
  for (const study of ['Botanist', 'Plantae']) {
    const local = rows.filter((row) => row.study === study)
    for (const form of new Set(local.map((row) => row.form))) {
      const group = local.filter((row) => row.form === form)
      const stats = { study, form, specimens: group.length, leafy: group.filter((r) => r.blades).length }
      for (const k of ['height_m', 'span_m', 'base_diameter_cm', 'blades', 'blade_cm', 'width_cm', 'nut_cm'])
        stats[k] = median(group.map((row) => row[k]).filter((v) => v !== null))
      summary.push(stats)
    }
  }
  csv(summary)
}
const birch = survey(initial).plants.find((p) => p.id === 'birch')
console.error('Default forest edge, birch', birch.seed, measure(birch.seed, birch.parameters))
