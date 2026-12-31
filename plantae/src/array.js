import { conditionDefaults, fields, keys, valueAt, validate } from './model.js'

export function resolutions(axes) {
  if (axes.length === 2 && axes.includes('extension')) return [2, 3, 4, 6, 8, 10]
  if (axes.length <= 3 && axes.includes('reproduction')) return [2, 3, 4, 5]
  if (axes.length === 2 && axes.includes('fate')) return [2, 3, 4, 5]
  if (axes.length === 2) return axes.some((k) => fields[k].items) ? [2, 3, 4] : [2, 3, 4, 6, 8]
  if (axes.length === 8) return [2]
  if (axes.length === 6) return [2, 3]
  return axes.some((k) => fields[k].items) ? [2, 3, 4] : [2, 3, 4, 5, 6]
}

export function layout(state) {
  const { seed, base, axes, n } = state
  validate(seed, base)
  const d = axes.length
  if (
    ![2, 3, 6, 8].includes(d) ||
    new Set(axes).size !== d ||
    axes.some((k) => !keys.includes(k)) ||
    !resolutions(axes).includes(n)
  )
    throw Error('Invalid array')
  // Put digits 0,2,4,... on columns and 1,3,5,... on rows. For a cube
  // only, wrap its Z slices into a short rectangular strip of tiles.
  const across = d === 3 ? Math.ceil(Math.sqrt(n)) : n ** (d / 2 - 1)
  const tiles = d === 3 ? n : across ** 2
  const cells = []
  for (let z = 0; z < tiles; z++) {
    const left = z % across,
      top = Math.floor(z / across)
    const digits =
      d === 3
        ? [z]
        : axes.slice(2).map((_, k) => Math.floor((k % 2 ? top : left) / n ** Math.floor(k / 2)) % n)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const coordinates = [x, y, ...digits]
        const params = { ...base }
        axes.forEach(
          (key, i) =>
            (params[key] =
              key === 'orbit'
                ? Math.round((360 * coordinates[i]) / n)
                : valueAt(key, coordinates[i] / (n - 1), n)),
        )
        cells.push({ row: top * n + y, col: left * n + x, coordinates, params })
      }
  }
  return { cells, across, tiles }
}

export function arrayJSON(state) {
  const { cells, across, tiles } = layout(state)
  const rows = Array.from({ length: Math.ceil(tiles / across) * state.n }, () =>
    Array(across * state.n).fill(null),
  )
  for (const { row, col, params } of cells) rows[row][col] = params
  return { version: 1, ...state, rows }
}

export function restore(data) {
  if (data.version !== 1) throw Error('Unrecognized format')
  const { seed, base, axes, n } = data
  const state = {
    seed,
    base: { ...conditionDefaults, gravity: 1, foliage: 'Automatic', ...(base || data.parameters) },
    axes: axes || ['wetness', 'habit', 'forks'],
    n: n ?? 4,
  }
  layout(state)
  return state
}
