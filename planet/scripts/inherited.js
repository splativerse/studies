// Development fixture. A 90 m parent survey owns the complete chute and apron.
import { random } from '../../atlas/paint.js'
import { assemble } from '../src/registered-grid.js'
import { drainage } from './diffusion/drainage.js'

export const side = 97
const toe = 58

function chart(phase, start, stop, depth) {
  const groundM = new Float64Array((stop - start) * side)
  for (let y = start; y < stop; y++)
    for (let x = 0; x < side; x++) {
      const across = x - 48 - 2 * Math.sin(phase + y / 12)
      const cliff = 32 * Math.max(0, toe - y)
      const inherited = depth * Math.exp(-((across / 5) ** 2))
      groundM[(y - start) * side + x] = 300 + cliff + (side - y) - inherited
    }
  return { east: 0, south: start, width: side, height: stop - start, turn: 0, groundM }
}

// Discrete packets count kg. Reworking changes the grain class of existing
// material without adding to the original release or moving it downhill again.
function release(ground, start, kg, wet, impacts, roll) {
  const coarse = new Uint32Array(ground.length)
  const fines = new Uint32Array(ground.length)
  const tracks = []
  let exported = 0
  for (let i = start; kg > 0; ) {
    tracks.push(i)
    const candidates = [i + side, i + side - 1, i + side + 1]
    if (candidates[0] >= ground.length || i % side === 0 || i % side === side - 1) {
      exported += kg
      break
    }
    const next = candidates.reduce((a, b) => (ground[b] < ground[a] ? b : a))
    const grade = (ground[i] - ground[next]) / (90 * (next === i + side ? 1 : Math.SQRT2))
    const retained = grade <= 0 ? kg : grade > 0.2 ? 0 : Math.ceil(kg * (wet ? 0.12 : 0.45))
    coarse[i] += retained
    kg -= retained
    if (!kg) break
    i = next
  }
  for (let pass = 0; pass < impacts; pass++)
    for (const i of tracks) {
      const broken = Math.floor(coarse[i] * (0.05 + roll() * 0.2))
      coarse[i] -= broken
      fines[i] += broken
    }
  return { coarse, fines, tracks, exported }
}

export function inheritedSurvey({
  seed = 704, split = 0, reverse = false, depth = 80, liquid = false,
  releaseKg = 10000, impacts = 0, streamDelivery = false,
} = {}) {
  if (![seed, split, releaseKg, impacts].every(Number.isSafeInteger) ||
      split < 0 || split >= side || releaseKg < 0 || releaseKg > 0xffffffff ||
      impacts < 0 || impacts > 100 || !Number.isFinite(depth) || depth < 0 || depth > 120)
    throw Error('Invalid history')
  const roll = random(seed)
  const phase = roll() * Math.PI * 2
  const charts = split
    ? [chart(phase, 0, split + 1, depth), chart(phase, split, side, depth)]
    : [chart(phase, 0, side, depth)]
  const { groundM } = assemble(side, reverse ? charts.reverse() : charts, ['groundM'])
  const start = 14 * side + Math.round(48 + 2 * Math.sin(phase + 14 / 12))
  const debris = release(groundM, start, releaseKg, streamDelivery, impacts, roll)
  const potential = drainage(groundM, side)
  // Fixed effective runoff of 1 mm per day on the wet control.
  const flowM3Day = potential.areaM2.map((a) => liquid ? a * 0.001 : 0)
  return { id: `${seed}:chute:0`, groundM, flowM3Day, ...debris }
}
