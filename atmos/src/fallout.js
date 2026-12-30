import { frozen } from './decks.js'
import { pressureFed } from './source.js'
import { medium, atmosphere } from './parcel.js'
const clamp = (x) => Math.max(0, Math.min(1, x))
// A one-event column budget. Use only the uncompressed field. Coordinates
// for an elevated cell are relative to that site's launch level.
const cache = new WeakMap()
function sources(v, threshold) {
  if (cache.get(v)?.threshold === threshold) return cache.get(v)
  const { n, step, origin, sigma, state } = v,
    p = v.local ?? v.params
  const liquid = new Float32Array(n * n),
    solid = new Float32Array(n * n)
  const gas = medium(p),
    cold = p.liquid === 'methane',
    freeze = cold ? 90.69 : 273.15
  const factor = (2 * gas.rho * p.radius * 1e-6) / 3
  let initial = 0
  for (let y = 0; y < n; y++) {
    const z = origin[1] + (y + 0.5) * step[1] - (v.ground ?? 0)
    const air = state.profile[Math.max(0, Math.min(state.profile.length - 1, Math.round(z / state.dz)))]
    const rho = air.p / (gas.Rd * air.T * (1 + air.vapor / gas.epsilon))
    const snow = clamp((freeze - air.T) / (cold ? 1 : 12))
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const concentration = sigma[i + n * (y + n * j)] * factor
        if (!concentration) continue
        initial += concentration * step[1]
        const formed = Math.max(0, concentration - 0.001 * threshold * rho) * step[1] * (1 - Math.exp(-0.9))
        liquid[i + n * j] += formed * (1 - snow)
        solid[i + n * j] += formed * snow
      }
  }
  const result = { threshold, liquid, solid, initial: initial / (n * n) }
  cache.set(v, result)
  return result
}
export function speed(d, rho, air, g, mu) {
  if (rho <= air || d <= 0) return 0
  let v = 1
  for (let i = 0; i < 8; i++) {
    const Re = Math.max(1e-7, (air * v * d) / mu)
    const Cd = Re < 1000 ? (24 / Re) * (1 + 0.15 * Re ** 0.687) : 0.44
    v = Math.sqrt((4 * d * g * (rho - air)) / (3 * Cd * air))
  }
  return v
}
function descend(v, diameter, snow) {
  const p = v.local ?? v.params,
    cold = p.liquid === 'methane',
    gas = medium(p)
  const env = atmosphere(p, v.layers),
    base = v.state.base ?? 0,
    freeze = cold ? 90.69 : 273.15
  const steps = Math.max(1, Math.ceil(base / 40)),
    dz = base / steps
  let time = 0,
    retained = 1,
    suspended = 0,
    fall = 0,
    travel = 0
  const path = []
  for (let j = steps; j >= 0; j--) {
    const z = j * dz,
      a = v.state.profile[Math.min(v.state.profile.length - 1, Math.round(z / v.state.dz))]
    const T = env.temp(z),
      rho = env.density(a.p, z)
    if (T > freeze + 1) snow = false
    if (T < freeze - (cold ? 0.2 : 8)) snow = true
    const material = snow ? (cold ? 492 : 180) : gas.rho
    const d = diameter * Math.cbrt((retained * gas.rho) / material)
    const mu = cold ? 6.5e-6 : 1.8e-5
    const vt = speed(d, material, rho, p.gravity, mu)
    fall = vt - (v.vertical ?? p.vertical ?? 0)
    path.push({ z, retained, fall, time })
    if (fall <= 0) {
      suspended = retained
      retained = 0
      break
    }
    if (!j) break
    const dt = dz / fall
    const D = ((cold ? 7e-6 : 2.4e-5) * (T / (cold ? 94 : 293)) ** 1.8 * 1e5) / a.p
    const deficit = ((1 - env.humidity(z)) * gas.saturation(T)) / ((cold ? 518 : 461.5) * T)
    const ventilation = 1 + 0.2 * Math.sqrt((rho * d * vt) / mu)
    // Diffusion-limited d² shrinkage. An empirical thermal resistance
    // reduces the vapor gradient at a cooled interface.
    const remain = clamp(1 - (8 * D * deficit * ventilation * 0.35 * dt) / (material * d * d))
    retained *= remain ** 1.5
    travel += ((v.wind ?? 0) + p.shear * z * 0.001) * dt
    time += dt
    if (!retained) {
      path.push({ z: z - dz, retained: 0, fall: 0, time })
      break
    }
  }
  return { diameter, snow, retained, suspended, time, travel, fall: Math.max(0, fall), path }
}
export function fallout(v, diameterMm = 1.5, threshold = 1) {
  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 2)
    throw Error('Invalid collection threshold')
  if (!Number.isFinite(diameterMm) || diameterMm < 0.2 || diameterMm > 4) throw Error('Invalid drop diameter')
  const { liquid, solid, initial } = sources(v, threshold),
    p = v.local ?? v.params
  const n = v.n,
    m = n * n,
    ground = new Float32Array(m)
  let liquidKgM2 = 0,
    solidKgM2 = 0,
    impactJm2 = 0,
    suspended = 0,
    formed = 0,
    travel = 0,
    seconds = 0
  const paths = []
  for (const source of [liquid, solid]) {
    const mass = source.reduce((a, b) => a + b, 0) / m
    if (!mass) continue
    formed += mass
    let fraction = 0
    for (const [scale, w] of [
      [0.45, 0.2],
      [1, 0.6],
      [1.55, 0.2],
    ]) {
      const drop = descend(v, 0.001 * diameterMm * scale, source === solid)
      const arrived = mass * w * drop.retained
      if (drop.snow) solidKgM2 += arrived
      else liquidKgM2 += arrived
      impactJm2 += 0.5 * arrived * drop.fall ** 2
      travel += arrived * drop.travel
      seconds += arrived * drop.time
      suspended += mass * w * drop.suspended
      fraction += w * drop.retained
      paths.push({ ...drop, mass: mass * w })
    }
    for (let i = 0; i < m; i++) ground[i] += source[i] * fraction
  }
  const delivered = liquidKgM2 + solidKgM2
  const vapor = Math.max(0, formed - delivered - suspended)
  const deck = pressureFed(p)
  const event = {
    tool: 'Atmos precipitation',
    version: 1,
    material: p.liquid === 'methane' ? 'CH4' : 'H2O',
    seed: v.seed,
    site: v.site,
    durationS: 900,
    kelvin: p.liquid === 'methane' ? p.temp : p.temp + 273.15,
    gravity: p.gravity,
    pressureKPa: p.pressure * 0.1,
    threshold,
    diameterMm,
    liquidKgM2,
    solidKgM2,
    boundary: deck ? 'pressure' : 'surface',
    impactJm2: deck ? null : impactJm2,
    crossingKineticJm2: deck ? impactJm2 : undefined,
    meanFlightS: delivered ? seconds / delivered : null,
    driftM: delivered ? travel / delivered : null,
    bearing: p.bearing,
    initial,
    formed,
    remaining: initial - formed,
    vapor,
    suspended,
    note: deck
      ? 'Mass per square metre crossing the launch pressure in a 900 s generation event. Further descent is outside the sounding.'
      : 'Single 900 s generation event. Eventual delivery per square metre averaged over the whole modeled footprint. Mass units kg/m². Drift reported separately.',
  }
  return { event, ground, paths }
}
export function precipitationPanel(node, v, save) {
  if (node.field === v) return
  node.field = v
  node.replaceChildren()
  const add = (tag, text = '') => {
    const x = document.createElement(tag)
    x.textContent = text
    node.append(x)
    return x
  }
  add('div', 'Precipitation · 15 min source').className = 'cap'
  const control = add('label', frozen(v.params) ? 'Ice particle diameter ' : 'Drop diameter ')
  const diameter = document.createElement('output'),
    input = document.createElement('input')
  Object.assign(input, { type: 'range', min: 0.2, max: 4, step: 0.1, value: 1.5 })
  control.append(diameter, input)
  const choice = add('label', 'Collection threshold ')
  const value = document.createElement('output'),
    cut = document.createElement('input')
  Object.assign(cut, { type: 'range', min: 0, max: 2, step: 0.05, value: 1 })
  choice.append(value, cut)
  const chart = add('canvas'),
    read = add('div'),
    info = add('p'),
    button = add('button', 'Save precipitation ↓')
  info.className = 'subtle'
  chart.width = 480
  chart.height = 158
  function draw() {
    diameter.value = input.value + ' mm'
    value.value = cut.value + ' g/kg dry gas'
    const { event: e, paths, ground } = fallout(v, +input.value, +cut.value)
    const ctx = chart.getContext('2d'),
      n = v.n
    ctx.fillStyle = '#142f45'
    ctx.fillRect(0, 0, 480, 158)
    const peak = ground.reduce((a, b) => Math.max(a, b), 0)
    for (let i = 0; i < ground.length; i++) {
      if (!ground[i]) continue
      ctx.fillStyle = 'rgba(92,225,241,' + Math.sqrt(ground[i] / peak) + ')'
      ctx.fillRect(((i % n) * 158) / n, (Math.floor(i / n) * 158) / n, Math.ceil(158 / n), Math.ceil(158 / n))
    }
    ctx.strokeStyle = '#668496'
    ctx.strokeRect(181, 10, 282, 120)
    for (const { path, mass } of paths) {
      ctx.strokeStyle = '#f3bb67'
      ctx.lineWidth = 1 + (6 * mass) / e.formed
      ctx.beginPath()
      for (const a of path)
        ctx.lineTo(182 + 280 * a.retained, 129 - (118 * a.z) / Math.max(0.001, v.state.base))
      ctx.stroke()
    }
    ctx.fillStyle = '#fff'
    ctx.font = '16px sans-serif'
    const deck = e.boundary === 'pressure'
    ctx.fillText(deck ? 'Mass crossing' : 'Landing mass', 18, 150)
    ctx.fillText('0%      Remaining      100%', 190, 150)
    const num = (x) => String(+x.toPrecision(3))
    read.replaceChildren()
    for (const [label, value] of [
      ['Formed', e.formed],
      ['Evaporated', e.vapor],
      ['Suspended', e.suspended],
      [deck ? 'Liquid through layer' : 'Liquid at surface', e.liquidKgM2],
      [deck ? 'Solid through layer' : 'Solid at surface', e.solidKgM2],
    ]) {
      const row = document.createElement('div'),
        out = document.createElement('span')
      row.className = 'values'
      out.textContent = num(value) + ' kg/m²'
      row.append(label, out)
      read.append(row)
    }
    info.textContent = !e.formed
      ? 'No precipitation formed.'
      : e.meanFlightS === null
        ? deck
          ? 'No crossing of the launch level.'
          : 'No surface delivery.'
        : num(e.meanFlightS) +
          ' s mean fall · ' +
          num(e.driftM) +
          ' m drift · ' +
          num(e.crossingKineticJm2 ?? e.impactJm2) +
          (deck ? ' J/m² crossing the launch level.' : ' J/m² impact.') +
          ' Map before drift. Profiles descend from cloud base.'
    button.onclick = () => save('precipitation-' + v.seed + '.json', JSON.stringify(e, null, 2))
  }
  cut.onchange = input.oninput = draw
  cut.oninput = () => (value.value = cut.value + ' g/kg dry gas')
  draw()
}
