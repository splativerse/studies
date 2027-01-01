// Registered charts share an integer grid and a common origin. turn counts clockwise quarter turns.
const axes = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
]

export function visit(n, chart, sample) {
  const { east, south, width, height, turn } = chart
  if (
    ![east, south, width, height, turn].every(Number.isInteger) ||
    width < 1 ||
    height < 1 ||
    width > n ||
    height > n ||
    turn < 0 ||
    turn > 3
  )
    throw Error('Invalid chart frame')
  const [dx, dy] = axes[turn]
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = east + x * dx - y * dy
      const j = south + x * dy + y * dx
      if (i < 0 || i >= n || j < 0 || j >= n) throw Error('Chart outside survey')
      sample(j * n + i, y * width + x)
    }
}

export function assemble(n, charts, fields) {
  if (!Number.isInteger(n) || n < 2) throw Error('Invalid survey')
  const seen = new Uint8Array(n * n)
  const source = Object.fromEntries(fields.map((k) => [k, new Float64Array(n * n)]))
  for (const chart of charts) {
    if (fields.some((k) => chart[k]?.length !== chart.width * chart.height))
      throw Error('Missing chart fields')
    visit(n, chart, (i, j) => {
      for (const k of fields) {
        const v = chart[k][j]
        if (!Number.isFinite(v)) throw Error('Invalid survey sample')
        if (seen[i] && source[k][i] !== v) throw Error('Conflicting survey samples')
        source[k][i] = v
      }
      seen[i] = 1
    })
  }
  if (seen.includes(0)) throw Error('Incomplete survey')
  return source
}
