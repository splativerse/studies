// Time in Myr, masses in Earth units. A deliberately reduced scenario model.
export const defaults = {
  solids: 10,
  growth: 1.5,
  clear: 3,
  cooling: 1,
  gas: 360,
  ice: 0,
  flux: 1,
  loss: 0,
  tidal: 0,
  strength: 0.84,
  intrusion: 40,
}
export const axes = {
  solids: ['Solid budget', 'M⊕', [1e-12, 0.003, 1, 5, 10, 18]],
  clear: ['Gas disk lifetime', 'Myr', [0.4, 1.5, 3, 5, 9]],
  growth: ['Growth time', 'Myr', [0.1, 0.5, 1.5, 4, 12]],
  cooling: ['Cooling time', 'Myr', [0.2, 0.5, 1, 2, 5]],
  gas: ['Gas available', 'M⊕', [0, 1, 10, 100, 360, 2400]],
  ice: ['Volatiles in solids', '%', [0, 0.5, 5, 20, 50]],
  flux: ['Stellar flux', 'S⊕', [0.005, 0.1, 1, 10, 100, 1000]],
  loss: ['Envelope loss', '%', [0, 25, 75, 99, 100]],
  tidal: ['Tidal heat', 'mW/m²', [0, 20, 100, 500, 2000]],
  strength: ['Stress / strength', '', [0.3, 0.55, 0.75, 0.95, 1.3]],
  intrusion: ['Intrusive melt', '%', [0, 25, 50, 75, 100]],
}
export const experiments = {
  'Growth paths': ['solids', 'clear', {}],
  Remnants: ['solids', 'ice', { gas: 0, flux: 0.05 }, [1e-16, 1e-12, 1e-9, 1e-6, 1e-4, 0.01]],
  'Gas capture': ['growth', 'clear', { solids: 10 }],
  'Giant planets': ['gas', 'cooling', { solids: 16, clear: 5, flux: 0.05 }],
  'Envelope loss': ['flux', 'loss', { solids: 6, growth: 1, clear: 3 }],
  'Lid regimes': ['strength', 'tidal', { solids: 1, gas: 0 }],
  'Ice shells': ['strength', 'tidal', { solids: 0.008, gas: 0, ice: 25, flux: 0.04 }],
}
export const classes = {
  R: 'Rock',
  I: 'Rock and ice',
  E: 'Gas-rich terrestrial',
  N: 'Rock–ice giant',
  G: 'Gas giant',
}
export const bounds = [1e-12, 1e-8, 1e-4, 0.01, 0.3, 2, 10, 50, 1300]
export const thermal = [1500, 900, 500, 350, 250, 180, 120, 80, 40]
export function classify(mass, gas, ice, temp) {
  const family = gas >= 0.5 ? 'G' : gas >= 0.01 ? 'N' : gas >= 0.0001 ? 'E' : ice >= 0.002 ? 'I' : 'R'
  const size = bounds.filter((v) => mass >= v).length
  const band = thermal.filter((v) => temp < v).length
  return { family, size, band, code: family + size + '·T' + band }
}
// Supply-limited growth. At fixed core mass the envelope/core ratio r obeys
// dr/dt=(1+9r)^2/(10 tau), which takes tau to go from zero to parity.
export function evolve(p, age) {
  const solid = (t) => p.solids * (-Math.expm1((-3 * t) / p.growth)) ** 3
  const end = Math.min(age, p.clear)
  let gas = 0,
    cross = null
  const steps = 512
  for (let i = 0; i < steps && gas < p.gas; i++) {
    const start = (i * p.clear) / steps
    if (start >= end) break
    const dt = Math.min(end - start, p.clear / steps),
      t = start + dt / 2,
      m = solid(t)
    const cooling = p.cooling * (10 / m) ** 3
    const rate = (m * (1 + (9 * gas) / m) ** 2) / (10 * cooling)
    gas = Math.min(p.gas, gas + dt * Math.min(rate, 500))
    if (cross === null && gas >= solid(t + dt / 2)) cross = t + dt / 2
  }
  const captured = gas
  if (age > p.clear) gas *= 1 - (p.loss / 100) * Math.min(1, (age - p.clear) / 500)
  const core = solid(age),
    mass = core + gas,
    fraction = gas / mass
  const temp = 278.3 * (p.flux * 0.7) ** 0.25
  const type = classify(mass, fraction, ((p.ice / 100) * core) / mass, temp)
  return { ...type, age, core, gas, captured, cross, mass, fraction, temp }
}
export function surface(p, b, weak) {
  if (b.fraction >= 0.01) return { name: 'Deep envelope', kind: 'gas' }
  if (b.mass < 0.0001) return { name: 'Small body', kind: 'clump' }
  if (b.temp >= 1500) return { name: 'Hot surface', kind: 'lava' }
  const ice = p.ice >= 1 && b.temp < 250
  const heat = 90 * b.core ** 0.3 * Math.exp((4500 - b.age) / 4200) + p.tidal
  const ratio = p.strength / (weak ? 0.65 : 1)
  let kind, name
  if (ice) {
    kind = 'ice'
    name = ratio >= 1 ? 'Mobile ice shell' : 'Fractured ice'
  } else if (heat < 24) {
    kind = 'crater'
    name = 'Cold stagnant lid'
  } else if (heat > 500 && p.intrusion < 55) {
    kind = 'lava'
    name = 'Heat pipes'
  } else if (heat > 110 && p.intrusion >= 65) {
    kind = 'soft'
    name = 'Squishy lid'
  } else if (ratio >= 1) {
    kind = 'plates'
    name = 'Mobile lid'
  } else if (ratio >= 0.87) {
    kind = 'soft'
    name = 'Regional mobility'
  } else {
    kind = 'plume'
    name = 'Stagnant lid'
  }
  return { name, kind, heat, ratio, scale: (3 * (ice ? 150 : 1200)) / heat }
}
export function grid(spec) {
  const { x, y, age, base, weak, range } = spec
  const xs = range || axes[x][2],
    ys = axes[y][2]
  return ys.flatMap((v) =>
    xs.map((u) => {
      const p = { ...base, [x]: u, [y]: v }
      const body = evolve(p, age)
      return { p, body, shell: surface(p, body, weak) }
    }),
  )
}
