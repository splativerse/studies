import { RATE, clamp } from './dsp.js'

// Virtual monitoring in air, after propagation through the chosen medium.
// x and forward are components of the unit direction towards the emitter.
// Rotation leaves the vertical component alone, so overhead sound stays centred.
export function headCue(p, x, forward) {
  const turn = (p.yaw * Math.PI) / 180
  const lateral = clamp(x * Math.cos(turn) - forward * Math.sin(turn), -1, 1)
  const side = Math.abs(lateral)
  const radius = p.radius / 1000
  // Woodworth path difference around a sphere. Keep the first arrival
  // at the geometric path time and delay only the opposite ear.
  const delay = (RATE * radius * (Math.asin(side) + side)) / 343
  return {
    near: lateral < 0 ? 0 : 1,
    delay,
    // First-order high shelf. Low frequencies wrap around the head.
    pole: Math.exp(-2 * 343 / (radius * RATE)),
    treble: 10 ** ((-17 * side) / 20),
  }
}

// Allow for fractional delay and decay of the shadow filter at the largest radius.
export const HEAD_TAIL = 96
export function addHead(output, samples, offset, gain, cue) {
  const near = output[cue.near],
    far = output[1 - cue.near]
  const shift = Math.floor(cue.delay),
    fraction = cue.delay - shift
  let low = 0
  for (let i = 0; i < samples.length + HEAD_TAIL - shift - 1; i++) {
    const y = i < samples.length ? gain * samples[i] : 0
    near[offset + i] += y
    low += (1 - cue.pole) * (y - low)
    const shadow = cue.treble * y + (1 - cue.treble) * low
    const j = offset + i + shift
    far[j] += (1 - fraction) * shadow
    far[j + 1] += fraction * shadow
  }
}
