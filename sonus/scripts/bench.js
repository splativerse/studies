import { RATE, DURATION } from '../../acoustics/dsp.js'
import { reflections, reflect } from '../../acoustics/echo.js'
import { channel, defaults } from '../../acoustics/physics.js'
const input = [0, 1].map((k) =>
  Float32Array.from({ length: DURATION * RATE }, (_, n) => Math.sin(0.15 * n + k) * 0.5),
)
for (const [name, echo, second, slope, tilt] of [
  ['wall', 50, 0, 0, 0],
  ['parallel', 40, 60, 0, 0],
  ['valley', 40, 60, 33, 28],
]) {
  const p = { ...defaults('air'), range: 50, echo, second, slope, tilt, reflect: 70, damping: 4 }
  const times = []
  let taps
  for (let k = 0; k < 13; k++) {
    const start = performance.now()
    const rays = reflections(p, channel(p))
    reflect(input, rays)
    taps = rays.length
    if (k >= 2) times.push(performance.now() - start)
  }
  console.log(name, taps, 'returns', times.sort((a, b) => a - b)[5].toFixed(2), 'ms for', DURATION, 'seconds')
}
