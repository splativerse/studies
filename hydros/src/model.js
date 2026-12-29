import { climate, climateFields, gases, validateEvent } from './climate.js'
// SI units. The liquid presets are reference states, freely editable in the lab.
export const liquids = {
  sea: ['Seawater', 1025, 0.00108, 73, 288, 1.339, '#066373', '#43cabe'],
  methane: ['Liquid methane', 450, 0.00017, 17.8, 94, 1.29, '#453426', '#d99039'],
  brine: ['Cold brine', 1170, 0.004, 78, 261, 1.37, '#1a5473', '#98d8eb'],
  water: ['Fresh water', 998, 0.001, 72.8, 293, 1.333, '#0e607c', '#6acad1'],
  oil: ['Viscous oil', 910, 0.36, 32, 293, 1.46, '#592d0a', '#eeaa2a'],
  basalt: ['Basaltic melt', 2700, 120, 350, 1450, 1.55, '#21131b', '#fc4511'],
}
export const forms = [
  'Wind sea',
  'Crossing swell',
  'Shoaling waves',
  'Impact rings',
  'Whirlpool',
  'Channel flow',
  'Swell transport',
]
export const fields = {
  span: ['Window', 'm', 0.05, 300, true],
  depth: ['Upstream depth', 'm', 0.003, 100, true],
  gravity: ['Gravity', 'm/s²', 0.2, 32, true],
  air: ['Gas density', 'kg/m³', 0.001, 12, true],
  rho: ['Liquid density', 'kg/m³', 300, 4000],
  mu: ['Dynamic viscosity', 'Pa·s', 0.00008, 10000, true],
  tension: ['Surface tension', 'mN/m', 5, 600, true],
  wind: ['Wind speed', 'm/s', 0, 36],
  heading: ['Direction', '°', 0, 360],
  current: ['Current', 'm/s', 0, 15],
  force: ['Disturbance', '%', 0, 100],
  size: ['Wavelength / window', '%', 6, 72],
  shelf: ['Depth loss', '%', 0, 98],
}
export const presets = {
  'Swell over a shelf': [
    'sea',
    6,
    { span: 170, size: 18, depth: 12, shelf: 96, force: 79, wind: 12, heading: 0 },
  ],
  'Passing wave group': [
    'sea',
    6,
    { span: 240, size: 11, depth: 18, shelf: 72, force: 86, wind: 0, packet: true, heading: 0 },
  ],
  'Wind fetch': ['water', 6, { span: 250, size: 8, depth: 10, shelf: 0, force: 0, wind: 16, heading: 0 }],
  'Freezing lake': [
    'water',
    6,
    {
      span: 64,
      size: 17,
      depth: 4,
      gasT: 257,
      startT: 273.15,
      flux: 12,
      wind: 8,
      hours: 28,
      mixed: 0.25,
      shelf: 74,
      heading: 0,
    },
  ],
  'Titan freeze': [
    'methane',
    6,
    {
      gravity: 1.352,
      span: 55,
      size: 16,
      depth: 4,
      gasT: 87,
      startT: 90.69,
      flux: 2,
      wind: 1.7,
      hours: 16,
      mixed: 0.45,
      shelf: 74,
      heading: 0,
    },
  ],
  'Ocean swell': ['sea', 1, {}],
  'Shallow shelf': [
    'sea',
    2,
    { span: 65, depth: 7, shelf: 95, heading: 12, wind: 10, size: 45, force: 80 },
  ],
  'Titan lake': ['methane', 0, { gravity: 1.352, air: 5.3, wind: 1.5, span: 18, depth: 4, force: 28 }],
  'Rain on a pool': ['water', 3, { span: 0.28, depth: 0.048, wind: 0.3, size: 13, force: 82 }],
  'Drain vortex': ['water', 4, { span: 3, depth: 0.65, current: 2.4, wind: 1.1, force: 85, size: 25 }],
  'Europa brine': ['brine', 1, { span: 24, depth: 14, gravity: 1.315, air: 0.001, wind: 0, force: 30 }],
  'Viscous stream': ['oil', 5, { span: 3, depth: 0.32, current: 0.8, wind: 1, force: 76 }],
  'Lava run': ['basalt', 5, { span: 15, depth: 1.5, current: 0.65, wind: 3, force: 88, air: 0.6 }],
}
export function liquidProps(fluid) {
  const [, rho, mu, tension] = liquids[fluid]
  return { fluid, rho, mu, tension }
}
export function preset(name) {
  const [fluid, form, extra] = presets[name]
  return {
    ...liquidProps(fluid),
    form,
    span: 44,
    depth: 8,
    gravity: 9.81,
    air: 1.22,
    wind: 13,
    heading: 28,
    current: 0,
    force: 67,
    size: 36,
    shelf: 78,
    ...(form === 6 ? climate(fluid) : {}),
    ...extra,
  }
}
export function check(p, seed) {
  if (
    !Number.isInteger(seed) ||
    seed < 0 ||
    seed > 4294967295 ||
    !p ||
    typeof p.fluid !== 'string' ||
    !Object.hasOwn(liquids, p.fluid) ||
    !Number.isInteger(p.form) ||
    !forms[p.form]
  )
    throw Error('Invalid liquid, process or seed')
  if (p.event != null) validateEvent(p.event, p.fluid)
  if (
    p.form === 6 &&
    (!Object.hasOwn(gases, p.gas) || typeof p.gas !== 'string' || typeof p.packet !== 'boolean')
  )
    throw Error('Invalid atmosphere or wave source')
  for (const [k, [label, , min, max]] of Object.entries(
    p.form === 6 ? { ...fields, ...climateFields } : fields,
  ))
    if (!Number.isFinite(p[k]) || p[k] < min || p[k] > max) throw Error('Invalid ' + label)
}
export function stream(seed) {
  return () => {
    seed = (seed + 0x9e3779b9) >>> 0
    let x = seed
    x = Math.imul(x ^ (x >>> 16), 0x21f0aaad)
    x = Math.imul(x ^ (x >>> 15), 0x735a2d97)
    return ((x ^ (x >>> 15)) >>> 0) / 4294967296
  }
}
export const tau = 2 * Math.PI
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x))
export const omega = (p, k, h = p.depth) =>
  Math.sqrt((p.gravity * k + ((p.tension * 0.001) / p.rho) * k ** 3) * Math.tanh(k * h))
export function derive(p) {
  const wave = (p.size * p.span) / 100,
    k = tau / wave,
    w = omega(p, k),
    nu = p.mu / p.rho
  const L = Math.sqrt((p.tension * 0.001) / p.rho / p.gravity)
  return {
    wave,
    k,
    w,
    nu,
    period: tau / w,
    speed: w / k,
    damping: 2 * nu * k * k,
    crossover: tau * L,
    Fr: p.current / Math.sqrt(p.gravity * p.depth),
    Re: (p.current * p.depth) / nu,
    We: (p.rho * p.current ** 2 * p.depth) / (p.tension * 0.001),
  }
}
export function value(key, f) {
  if (key === 'fluid') return Object.keys(liquids)[Math.round(f * (Object.keys(liquids).length - 1))]
  if (key === 'form') return Math.round(f * 5) // preserve v1 atlas ordering
  const [, , a, b, log] = fields[key] ?? climateFields[key]
  return clamp(log ? a * (b / a) ** f : a + (b - a) * f, a, b)
}
export const axes = ['form', 'fluid', ...Object.keys(fields)]
export const available = (p) =>
  p.form === 6
    ? [
        ...axes.filter((k) => (!p.event || k !== 'fluid') && !['form', 'air'].includes(k)),
        ...Object.keys(climateFields),
      ]
    : axes
export function atlas({ base, seed, axis, n, time }) {
  check(base, seed)
  if (
    !Number.isFinite(time) ||
    time < 0 ||
    time > 1e6 ||
    ![2, 3, 4, 6].includes(n) ||
    !Array.isArray(axis) ||
    ![2, 3].includes(axis.length) ||
    new Set(axis).size !== axis.length ||
    !axis.every((k) => available(base).includes(k))
  )
    throw Error('Invalid sweep')
  const sample = (i, key) => value(key, i / (n - 1))
  const panels = []
  for (let z = 0; z < (axis.length === 3 ? n : 1); z++) {
    const rows = []
    for (let y = 0; y < n; y++) {
      const row = []
      for (let x = 0; x < n; x++) {
        const vars = Object.fromEntries(axis.map((key, i) => [key, sample([x, y, z][i], key)]))
        if (base.form === 6) {
          const fluid = vars.fluid ?? base.fluid
          for (const k of ['startT', 'gasT']) {
            if (!(k in vars)) continue
            const [, , lo, hi, log] = climateFields[k]
            const t = log ? Math.log(vars[k] / lo) / Math.log(hi / lo) : (vars[k] - lo) / (hi - lo)
            vars[k] =
              fluid === 'methane'
                ? 82 + 30 * t
                : k === 'startT' && fluid === 'basalt'
                  ? 1250 + 300 * t
                  : 245 + 85 * t
          }
          if (vars.fluid && !('startT' in vars)) vars.startT = climate(fluid).startT
        }
        row.push({ ...base, ...(vars.fluid ? liquidProps(vars.fluid) : {}), ...vars })
      }
      rows.push(row)
    }
    panels.push(rows)
  }
  return panels
}
