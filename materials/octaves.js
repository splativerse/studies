import { clamp, noiseField } from './surface.js'

export const variation = { octaves: 4, persistence: 55, lacunarity: 2, strength: 55 }

// Round frequencies to whole cycles so each band closes independently.
// Skip detail below two pixels. Dividing by the total weight bounds the
// amplitude even at 100% persistence.
export function octaveField(seed, n, { octaves, persistence, lacunarity, strength }) {
  if (
    !Number.isInteger(octaves) ||
    octaves < 1 ||
    octaves > 7 ||
    !(
      persistence >= 0 &&
      persistence <= 100 &&
      strength >= 0 &&
      strength <= 100 &&
      lacunarity >= 1.5 &&
      lacunarity <= 3
    )
  )
    throw Error('Invalid octave settings')
  const noise = noiseField(seed ^ 0x4e6bcd2)
  const bands = []
  let weight = 1,
    total = 0
  for (let i = 0; i < octaves; i++) {
    const cycles = Math.round(2 * lacunarity ** i)
    if (cycles > Math.min(n / 2, 256) || !weight) break
    bands.push({ cycles, weight })
    total += weight
    weight *= persistence / 100
  }
  return (x, y) => {
    let value = 0
    for (const { cycles, weight } of bands) value += weight * noise(x, y, cycles)
    return (value * strength) / (100 * total)
  }
}

export function vary(f, n, seed, settings) {
  const sample = octaveField(seed, n, settings)
  if (!settings.strength) return
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = 5 * (x + n * y)
      const value = sample((x + 0.5) / n, (y + 0.5) / n)
      for (let c = 0; c < 3; c++) f[i + c] = clamp(f[i + c] * (1 + 0.88 * value))
      f[i + 3] = clamp(f[i + 3] + 0.22 * value)
      f[i + 4] = clamp(f[i + 4] - 0.31 * value)
    }
}
