import { RATE, clamp } from './dsp.js'
export function wav(channels, gain = 1) {
  const size = channels[0].length * 4,
    out = new ArrayBuffer(size + 44),
    v = new DataView(out)
  const tag = (at, s) => [...s].forEach((x, i) => v.setUint8(at + i, x.charCodeAt(0)))
  const u32 = (at, x) => v.setUint32(at, x, true),
    u16 = (at, x) => v.setUint16(at, x, true)
  tag(0, 'RIFF')
  u32(4, size + 36)
  tag(8, 'WAVEfmt ')
  u32(16, 16)
  u16(20, 1)
  u16(22, 2)
  u32(24, RATE)
  u32(28, RATE * 4)
  u16(32, 4)
  u16(34, 16)
  tag(36, 'data')
  u32(40, size)
  let j = 44
  for (let i = 0; i < channels[0].length; i++)
    for (const channel of channels) {
      v.setInt16(j, Math.round(32767 * clamp(channel[i] * gain, -1, 1)), true)
      j += 2
    }
  return out
}
