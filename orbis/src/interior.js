import { silicates } from './classification.js'
// Effective densities (g/cm³) set relative volumes only. The closed layer
// boundaries are schematic even for a giant with a diffuse interior.
export const materials = {
  mixed: [
    'Mixed grains',
    2,
    '#c9a784',
    'Small bodies keep their metal, silicate and volatile grains together.',
  ],
  metal: ['Metal core', 11, '#ffdf8b', 'Dense metal assigned to the center of the body.'],
  mantle: [
    'Mixed mantle',
    4.5,
    '#dd783d',
    'Surviving silicate plus any water and metal assigned to the mantle.',
  ],
  rock: ['Silicate mantle', 4.5, '#df6934', 'The remainder of the dry material forms a rocky shell.'],
  carbon: ['Carbon compounds', 3, '#be9fd7', 'All carbon-bearing material shares one illustrative density.'],
  other: ['Other volatiles', 1.3, '#59bda2', 'Other volatile compounds such as ammonia.'],
  water: ['Water and ice', 1.5, '#64c6ef', 'Condensed water includes ice and liquid at any depth.'],
  fluid: [
    'Water envelope',
    0.8,
    '#a4c0e3',
    'An illustrative hot water layer with unresolved pressure and temperature gradients.',
  ],
  ice: [
    'Volatiles',
    1.5,
    '#9ee7f7',
    'Water and other volatile material delivered with solids. Its phase is unresolved.',
  ],
  deep: [
    'Deep H/He',
    1.8,
    '#6486df',
    'A dense inner region illustrates compression. Its edge does not predict a metallic transition.',
  ],
  gas: [
    'Outer H/He',
    0.45,
    '#48cabb',
    'Captured gas that remains after escape, outside any dense inner region.',
  ],
}
export function layers({ body: b, p, impact, inventory: q, shell }, metal) {
  const rows = []
  function add(id, mass) {
    if (mass > 0) rows.push({ id, mass, density: materials[id][1] })
  }
  if (q && shell.kind === 'clump' && q.phase === 'Condensed') add('mixed', b.core)
  else if (q) {
    add('metal', (b.mass * q.metal) / 100)
    add('rock', (b.mass * silicates(q)) / 100)
    add('carbon', (b.mass * q.carbon) / 100)
    if (q.phase === 'Condensed') add('water', (b.mass * q.water) / 100)
    add('other', (b.mass * q.other) / 100)
    if (q.phase !== 'Condensed') add('fluid', (b.mass * q.water) / 100)
  } else if (impact) {
    add('metal', impact.core)
    add('mantle', impact.mantle)
    add('ice', impact.outerWater)
    const m = rows.find((r) => r.id === 'mantle')
    m.density = m.mass / (impact.silicate / 4.5 + impact.mixedWater / 1.5 + impact.mixedMetal / 11)
  } else if (b.mass < 1e-4) add('mixed', b.core)
  else {
    const volatiles = (b.core * p.ice) / 100
    const dry = b.core - volatiles
    add('metal', (dry * metal) / 100)
    add('rock', dry * (1 - metal / 100))
    add('ice', volatiles)
  }
  // Smoothly separate deep and outer gas as the envelope grows.
  const deep = 0.6 * Math.max(0, Math.min(1, (b.gas - 20) / 180))
  add('deep', b.gas * deep)
  add('gas', b.gas * (1 - deep))
  const volume = rows.reduce((v, r) => v + r.mass / r.density, 0)
  let enclosed = 0
  for (const row of rows) {
    row.inner = Math.cbrt(enclosed / volume)
    enclosed += row.mass / row.density
    row.outer = Math.cbrt(enclosed / volume)
  }
  return rows
}
