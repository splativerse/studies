// Local reference environments. The six process weights are illustrative,
// not measured planet-wide rates or a simulation of a particular landing site.
function site(native, liquid, wind, cycles, impact, volatile, coat, tint, note) {
  return { native, liquid, wind, cycles, impact, volatile, coat, tint, note }
}
export const worlds = {
  'Earth river': site(
    'Granite',
    1,
    0.07,
    0.22,
    0.08,
    0,
    0.07,
    0x897657,
    'Water transport rounds edges. Soluble minerals develop recesses.',
  ),
  'Earth desert': site(
    'Sandstone',
    0.06,
    0.94,
    0.58,
    0.08,
    0,
    0.19,
    0xc37b47,
    'Wind-driven sand cuts facets. Resistant beds form ledges.',
  ),
  Mercury: site(
    'Basalt',
    0,
    0,
    1,
    0.85,
    1,
    0.18,
    0xa49788,
    'Volatile loss may form bright, shallow hollows. The texture borrows that landscape motif at specimen scale.',
  ),
  Venus: site(
    'Basalt',
    0,
    0.19,
    0.04,
    0.14,
    0,
    0.36,
    0xb97836,
    'Hot volcanic lowland. Dark flow rock with a hypothetical weathering rind and little thermal cycling.',
  ),
  Mars: site(
    'Basalt',
    0,
    1,
    0.65,
    0.3,
    0.09,
    0.46,
    0xbe5734,
    'Wind abrasion and iron-colored dust on a cold, dry surface.',
  ),
  Moon: site(
    'Basalt',
    0,
    0,
    0.87,
    1,
    0,
    0.14,
    0x919095,
    'Impact chips and thermal cycling dominate an airless surface.',
  ),
  Bennu: site(
    'Carbonaceous',
    0,
    0,
    1,
    0.68,
    0.04,
    0.14,
    0x38332e,
    'A carbon-rich asteroid boulder assembled from fragments and split by day–night thermal stress.',
  ),
  'Metal asteroid': site(
    'Iron nickel',
    0,
    0,
    0.76,
    0.99,
    0,
    0.19,
    0x685643,
    'Hypothetical fragment of a differentiated body. Metallic grains cut by impacts.',
  ),
  Titan: site(
    'Water ice',
    0.92,
    0.23,
    0.05,
    0.04,
    0.04,
    0.48,
    0xa16224,
    'A methane channel with water-ice cobbles and an organic surface coating.',
  ),
  'Titan dunes': site(
    'Organic',
    0.02,
    0.9,
    0.05,
    0.03,
    0.02,
    0.13,
    0xb66819,
    'Organic haze particles may sinter into larger dune grains between episodes of wind transport.',
  ),
  Pluto: site(
    'Water ice',
    0,
    0.02,
    0.18,
    0.29,
    1,
    0.38,
    0xe0b59d,
    'Hard water ice with a patchy volatile mantle and sublimation pits.',
  ),
  Europa: site(
    'Water ice',
    0,
    0,
    0.97,
    0.19,
    0.32,
    0.13,
    0xb2774e,
    'Tidal stresses open fissures in a fractured ice crust.',
  ),
  Comet: site(
    'Dust and ice',
    0,
    0,
    0.82,
    0.31,
    1,
    0.56,
    0x463e37,
    'A porous dust and ice aggregate with pits from sublimation during solar heating.',
  ),
  Brine: site(
    'Salt',
    0.86,
    0.49,
    0.46,
    0.1,
    0.37,
    0.29,
    0xefd5ce,
    'Fictional salt flat. Evaporation grows cubic salt crystals before brine redissolves their edges.',
  ),
  Glass: site(
    'Glass',
    0,
    1,
    0.73,
    0.47,
    0,
    0.18,
    0x9382b3,
    'Fictional glass desert. Melt quenches into dark shards sculpted by sandstorms.',
  ),
  Ember: site(
    'Scoria',
    0,
    0.33,
    1,
    0.63,
    0.04,
    0.36,
    0x973b16,
    'Fictional volcanic world with porous ejecta and severe thermal shock.',
  ),
  'Earth volcanic': site(
    'Basalt',
    0.08,
    0.19,
    0.58,
    0.04,
    0,
    0.13,
    0x9e6548,
    'Cooled lava and loose ejecta. Cooling opens fractures and oxidation colors the exposed surfaces.',
  ),
}
// Pale / base / dark colors describe local material, independent of site coatings.
function rock(pale, base, dark, density, resistance, layers, voids, soluble, grain) {
  return { pale, base, dark, density, resistance, layers, voids, soluble, grain }
}
export const rocks = {
  Granite: rock(0xefe0cb, 0xae9282, 0x27272b, 2670, 0.84, 0.09, 0.01, 0.06, 1),
  Basalt: rock(0x81878a, 0x41454b, 0x191d20, 2950, 0.82, 0.04, 0.13, 0.07, 0.28),
  Sandstone: rock(0xf3c993, 0xca7947, 0x693321, 2250, 0.39, 0.97, 0.09, 0.32, 0.54),
  Limestone: rock(0xf4ebcc, 0xbeb397, 0x635641, 2490, 0.48, 0.44, 0.1, 1, 0.25),
  Gneiss: rock(0xe2d7c2, 0x887c72, 0x292735, 2730, 0.74, 0.92, 0.01, 0.09, 0.68),
  'Water ice': rock(0xecffff, 0x86c8d6, 0x1f5270, 917, 0.49, 0.32, 0.035, 0.13, 0.12),
  Organic: rock(0xcb8440, 0x683921, 0x190f0c, 1050, 0.25, 0.18, 0.12, 0.14, 0.65),
  'Iron nickel': rock(0xf3dfba, 0x948573, 0x383435, 7750, 0.98, 0.13, 0.03, 0.03, 0.64),
  Carbonaceous: rock(0x98958e, 0x494747, 0x181a1b, 1770, 0.33, 0.13, 0.52, 0.12, 0.6),
  'Dust and ice': rock(0xe1e6ea, 0x837a6f, 0x2a2323, 540, 0.16, 0.18, 0.86, 0.27, 0.65),
  Salt: rock(0xfff9e6, 0xebbdb2, 0xad5350, 2150, 0.31, 0.42, 0.08, 1, 0.31),
  Glass: rock(0xa491b0, 0x3f3448, 0x17131c, 2400, 0.71, 0.12, 0.03, 0.02, 0.04),
  Scoria: rock(0xb65a3d, 0x6e332b, 0x201a19, 2600, 0.32, 0.02, 1, 0.13, 0.39),
  Andesite: rock(0xbdb4a9, 0x716c69, 0x302d30, 2670, 0.74, 0.06, 0.09, 0.08, 0.56),
}
export const origins = {
  'Slow cooling': 'Melt cools slowly. Coarse interlocking crystals define the fresh surface.',
  'Lava contraction': 'A cooling flow contracts into a prism bounded by column joints.',
  'Gas expansion': 'Gas escaping from erupted melt leaves a vesicular crust.',
  Sedimentation: 'Successive beds compact and cement. Weaker layers erode into ledges.',
  Metamorphism: 'Deformation folds mineral bands and stretches the rock along its fabric.',
  'Impact welding': 'Angular fragments are fused by impact melt into a breccia.',
  Freezing: 'Successive freezing fronts leave cloudy bands inside a coherent block.',
  'Tidal refreezing': 'Repeated opening and refreezing builds paired ridges around a central seam.',
  'Haze sintering':
    'Organic particles accumulate and bond into lobate grains. This is a proposed Titan process.',
  'Dust accretion': 'Porous aggregates of primitive material collect into a larger clast.',
  Reaccumulation: 'Previously shattered material collects into irregular, weakly joined blocks.',
  'Metal segregation':
    'Dense metal separates in a molten parent body, cools and later breaks into fragments.',
  Evaporation: 'A concentrating brine deposits crystals with planar cleavage.',
  'Frost deposition':
    'Repeated deposition from vapor builds nested, uneven frost terraces on a cold substrate.',
  'Flow banding': 'Shear in moving melt stretches contrasting layers into lenses before solidification.',
  Quenching: 'Rapid cooling preserves glass and a curved shell-like fracture pattern.',
  'Rope folds':
    'The pliable skin of pāhoehoe buckles as slower crust meets moving lava. Fold spacing follows fabric scale.',
  'Clinker breakup':
    'The brittle skin of an ʻaʻā flow breaks into rough, jagged pieces as the flow advances.',
  'Block fracture':
    'A thick coherent crust fractures into angular blocks with broad faces. Andesitic flows can develop this surface.',
}
const typical = {
  Andesite: 'Block fracture',
  Granite: 'Slow cooling',
  Basalt: 'Lava contraction',
  Sandstone: 'Sedimentation',
  Limestone: 'Sedimentation',
  Gneiss: 'Metamorphism',
  'Water ice': 'Freezing',
  Organic: 'Haze sintering',
  Scoria: 'Gas expansion',
  Carbonaceous: 'Reaccumulation',
  'Iron nickel': 'Metal segregation',
  'Dust and ice': 'Dust accretion',
  Salt: 'Evaporation',
  Glass: 'Quenching',
}
const regional = { Moon: 'Impact welding', Mercury: 'Impact welding', Europa: 'Tidal refreezing' }
export const localOrigin = (world, material) =>
  (worlds[world].native === material && regional[world]) || typical[material]
const scalar = (label, hint) => ({ label, hint, min: 0, max: 100, unit: '', step: 1 })
export const fields = {
  world: { label: 'World', items: Object.keys(worlds), hint: 'Local process weights and weathering tint' },
  material: {
    label: 'Material',
    items: ['Local', ...Object.keys(rocks)],
    hint: 'Local follows the world, explicit materials stay fixed',
  },
  origin: {
    label: 'Formation',
    items: ['Typical', ...Object.keys(origins)],
    hint: 'Formation of the parent material before surface exposure',
  },
  fabric: scalar('Fabric scale', 'Fine mineral, bed or aggregate texture → coarse domains'),
  size: {
    label: 'Long axis',
    hint: 'Longest bounding-box dimension in millimetres. Log scale',
    min: 0.0625,
    max: 64000,
    log: true,
  },
  form: scalar('Proportions', 'Thin slab → equant block → column'),
  cleavage: scalar('Cleavage', 'Tendency to split into plates along planes of weakness, including bedding'),
  roundness: scalar('Roundness', 'Sharp edges → local weathering at 50 → fully rounded edges'),
  joints: scalar('Jointing', 'Intact mass → angular fracture planes and seams'),
  bedding: scalar('Layering', 'Strength of planar or folded bands and differential erosion'),
  pores: scalar('Vesicles', 'Initial pits and cavities, strongest in scoria'),
  exposure: scalar('Exposure', 'Fresh break → prolonged exposure to the selected processes'),
  transport: scalar('Transport', 'Rolling and tumbling in the local fluid'),
  wind: scalar('Wind abrasion', 'Directional cutting and fluting by windblown grains'),
  stress: scalar('Cyclic stress', 'Repeated cooling, freezing or tidal stress along weaknesses'),
  solution: scalar('Surface loss', 'Chemical attack in liquid or sublimation of volatile surfaces'),
  impact: scalar('Impacts', 'Chipping and impact scars'),
}
export const keys = Object.keys(fields)
export const defaults = {
  world: 'Earth river',
  material: 'Local',
  origin: 'Typical',
  fabric: 55,
  size: 350,
  form: 44,
  cleavage: 50,
  roundness: 50,
  joints: 74,
  bedding: 74,
  pores: 46,
  exposure: 48,
  transport: 98,
  wind: 85,
  stress: 54,
  solution: 77,
  impact: 55,
}
const volcanic = {
  world: 'Earth volcanic',
  material: 'Basalt',
  transport: 0,
  wind: 12,
  exposure: 18,
  bedding: 6,
  solution: 24,
  stress: 72,
  impact: 10,
}
export const studies = {
  'World survey': [{ material: 'Local', size: 450, exposure: 85 }, ['world', 'exposure']],
  'Birth & erosion': [{ material: 'Granite', exposure: 0 }, ['origin', 'exposure']],
  'Shape & wear': [{ material: 'Granite' }, ['form', 'exposure', 'material']],
  'Sand to boulders': [{ size: 0.24 }, ['size', 'form', 'exposure']],
  'River cobbles': [{ size: 84, exposure: 93, form: 32 }, ['transport', 'joints', 'form']],
  'Cleavage & roundness': [
    { world: 'Earth desert', material: 'Sandstone', size: 920, form: 36, bedding: 94, transport: 3 },
    ['cleavage', 'roundness'],
  ],
  'Desert strata': [
    { world: 'Earth desert', size: 1450, bedding: 100, form: 28, exposure: 84 },
    ['bedding', 'form', 'wind'],
  ],
  'Folded gneiss': [
    { material: 'Gneiss', size: 960, bedding: 100, form: 35 },
    ['bedding', 'joints', 'exposure'],
  ],
  'Limestone karst': [
    { material: 'Limestone', solution: 100, size: 3200, exposure: 97, transport: 6 },
    ['solution', 'exposure', 'joints'],
  ],
  'Basalt columns': [
    { material: 'Basalt', exposure: 15, form: 84, joints: 95, size: 5600 },
    ['form', 'stress', 'joints'],
  ],
  'Mercury hollows': [
    { world: 'Mercury', size: 4700, stress: 85, exposure: 87, solution: 95 },
    ['solution', 'stress', 'impact'],
  ],
  'Venus lava plain': [
    { world: 'Venus', form: 31, size: 1800, exposure: 80 },
    ['joints', 'form', 'exposure'],
  ],
  'Mars lake beds': [
    { world: 'Mars', material: 'Sandstone', size: 1850, form: 24, bedding: 100, wind: 85, exposure: 90 },
    ['wind', 'bedding', 'form'],
  ],
  'Mars ventifacts': [{ world: 'Mars', size: 220, exposure: 93, wind: 100 }, ['wind', 'form', 'stress']],
  'Bennu rubble': [
    { world: 'Bennu', exposure: 89, joints: 95, stress: 95, size: 3700 },
    ['stress', 'impact', 'joints'],
  ],
  'Metal asteroid': [
    { world: 'Metal asteroid', size: 620, exposure: 88, impact: 94 },
    ['impact', 'form', 'fabric'],
  ],
  'Comet fragment': [
    { world: 'Comet', pores: 85, exposure: 89, solution: 97, size: 7200 },
    ['solution', 'exposure', 'fabric'],
  ],
  'Lunar ejecta': [{ world: 'Moon', size: 72, impact: 100, exposure: 87 }, ['impact', 'stress', 'exposure']],
  'Titan channel': [{ world: 'Titan', size: 120, exposure: 92, form: 33 }, ['transport', 'exposure', 'form']],
  'Titan dune grains': [
    { world: 'Titan dunes', material: 'Organic', size: 0.27, transport: 0, wind: 100, exposure: 83 },
    ['size', 'wind', 'form'],
  ],
  'Pluto ice blocks': [
    { world: 'Pluto', size: 9500, solution: 90, exposure: 76 },
    ['solution', 'joints', 'form'],
  ],
  'Europa fissures': [
    { world: 'Europa', size: 17000, stress: 96, exposure: 82, form: 22 },
    ['stress', 'joints', 'bedding'],
  ],
  'Brine salt pans': [
    { world: 'Brine', size: 34, transport: 0, exposure: 33 },
    ['solution', 'exposure', 'fabric'],
  ],
  'Glass desert': [{ world: 'Glass', size: 240, form: 33, exposure: 70 }, ['wind', 'form', 'fabric']],
  'Ember lava field': [{ world: 'Ember', size: 1500, pores: 90, exposure: 63 }, ['pores', 'impact', 'form']],
  'Basalt over tephra': [
    { ...volcanic, origin: 'Gas expansion', size: 2600, joints: 76, form: 42, pores: 62 },
    ['size', 'pores', 'form'],
  ],
  'Pāhoehoe · rope folds': [
    { ...volcanic, origin: 'Rope folds', size: 3600, form: 15, fabric: 64, pores: 17, joints: 18 },
    ['fabric', 'form', 'exposure'],
  ],
  'ʻAʻā · clinker': [
    { ...volcanic, origin: 'Clinker breakup', size: 1800, form: 50, joints: 86, pores: 78, fabric: 42 },
    ['pores', 'form', 'fabric'],
  ],
  'Andesite · block flow': [
    {
      ...volcanic,
      material: 'Andesite',
      origin: 'Block fracture',
      size: 8100,
      form: 47,
      joints: 97,
      pores: 11,
    },
    ['form', 'joints', 'stress'],
  ],
  'Scoria · cinder bed': [
    { ...volcanic, material: 'Scoria', origin: 'Gas expansion', size: 420, form: 46, pores: 99, joints: 56 },
    ['pores', 'size', 'exposure'],
  ],
}
export const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x))
export const mix = (x, y, t) => x + (y - x) * t
export function validate(seed, p) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295) throw Error('Invalid seed')
  for (const [key, { items, min, max }] of Object.entries(fields)) {
    const v = p[key] === undefined && ['cleavage', 'roundness'].includes(key) ? defaults[key] : p[key]
    if (items ? !items.includes(v) : !Number.isFinite(v) || v < min || v > max) throw Error('Invalid ' + key)
  }
}
export function sample(k, t) {
  const f = fields[k]
  if (f.items) {
    const items = k === 'world' ? f.items : f.items.slice(1)
    return items[Math.round(t * (items.length - 1))]
  }
  return f.log ? +(f.min * (f.max / f.min) ** t).toPrecision(5) : Math.round(mix(f.min, f.max, t))
}
export function format(k, v) {
  if (k !== 'size') return String(v)
  const unit = v >= 1000 ? [0.001, ' m'] : v < 1 ? [1000, ' µm'] : [1, ' mm']
  return +(v * unit[0]).toPrecision(4) + unit[1]
}
export function grade(mm) {
  return mm < 0.0625
    ? 'Silt'
    : mm < 2
      ? 'Sand'
      : mm < 4
        ? 'Granule'
        : mm < 64
          ? 'Pebble'
          : mm < 256
            ? 'Cobble'
            : 'Boulder'
}
export function derive(p) {
  const w = worlds[p.world],
    material = p.material === 'Local' ? w.native : p.material
  const origin = p.origin === 'Typical' ? localOrigin(p.world, material) : p.origin
  const r = rocks[material]
  const time = p.exposure / 100,
    size = clamp(Math.log2(p.size * 16) / 20)
  const wear = time * (1.22 - 0.41 * r.resistance)
  const roll = clamp(((wear * w.liquid * p.transport) / 78) * (1.2 - 0.46 * size))
  const cut = clamp((wear * w.wind * p.wind) / 100)
  const cracks = clamp((wear * w.cycles * p.stress) / 90)
  const dissolve = clamp(
    (wear *
      ((p.world === 'Titan' ? 0 : w.liquid) * r.soluble +
        w.volatile * (['Water ice', 'Dust and ice'].includes(material) || p.world === 'Mercury' ? 1 : 0.12)) *
      p.solution) /
      100,
  )
  const scars = clamp((wear * w.impact * p.impact) / 100)
  const pores = clamp(
    (((0.14 +
      0.38 * r.voids +
      (['Gas expansion', 'Clinker breakup'].includes(origin)
        ? 0.81
        : origin === 'Dust accretion'
          ? 0.57
          : 0)) *
      p.pores) /
      100) *
      (0.5 + size) +
      dissolve * 0.71,
  )
  const layers =
    (p.bedding / 100) *
    (['Metamorphism', 'Sedimentation'].includes(origin) ? 1 : r.layers * 0.52) *
    (0.24 + 0.87 * size)
  const joint = p.joints / 100
  const weathered = clamp(0.055 + 0.32 * (1 - joint) + 0.93 * roll + 0.19 * dissolve + 0.075 * cut)
  const bias = ((p.roundness ?? 50) - 50) / 50
  const rounding = mix(weathered, bias < 0 ? 0 : 1, Math.abs(bias))
  const cleavage = (p.cleavage ?? 50) / 100
  const relief = (0.038 + 0.125 * joint + 0.07 * cracks + 0.055 * scars) * (1 - 0.94 * rounding)
  // Coherent exposed beds can part along laminae. Strong transport
  // rounds away the edges. Use one style for the mesh and its fines.
  let plates = 'none'
  if (origin === 'Block fracture' && cleavage > 0) plates = 'slabs'
  else if (cleavage > 0 && rounding < 0.72 && (layers > 0.13 || cleavage > 0.75)) {
    if (material === 'Sandstone' && origin === 'Sedimentation')
      plates = p.fabric < 30 ? 'flakes' : p.joints > 87 ? 'slabs' : 'ledges'
    else if (material === 'Gneiss' && origin === 'Metamorphism') plates = 'flakes'
    else if (material === 'Limestone' && origin === 'Sedimentation') plates = 'slabs'
    else if (cleavage > 0.75 && ['Basalt', 'Granite', 'Andesite'].includes(material)) plates = 'flakes'
  }
  return {
    plates,
    cleavage,
    material,
    origin,
    w,
    r,
    size,
    roll,
    cut,
    cracks,
    dissolve,
    scars,
    pores,
    layers,
    joint,
    rounding,
    relief,
    coat: w.coat * time,
  }
}
export function stream(seed) {
  return () => {
    let n = (seed = (seed + 0x9e3779b9) >>> 0)
    n = Math.imul(n ^ (n >>> 16), 0x21f0aaad)
    n = Math.imul(n ^ (n >>> 15), 0x735a2d97)
    return ((n ^ (n >>> 15)) >>> 0) / 4294967296
  }
}
