import { keys, check, sample } from './model.js'
export function choices(axes) {
  if (axes.length === 8) return [2]
  if (axes.length === 6) return [2, 3]
  if (axes.length === 2) return [2, 3, 4, 6, 8]
  return [2, 3, 4, 5, 6]
}

// Paired base-n digits for X and Y. A cube has one panel per Z.
export function atlas({ axes, seed, base, n }) {
  check(seed, base)
  if (
    !Array.isArray(axes) ||
    ![2, 3, 6, 8].includes(axes.length) ||
    axes.some((k) => !keys.includes(k)) ||
    new Set(axes).size !== axes.length ||
    !choices(axes).includes(n)
  )
    throw Error('Invalid axes or sample count')
  const pages = n ** (axes.length - 2)
  const across = Math.ceil(Math.sqrt(pages))
  const rows = Array.from({ length: Math.ceil(pages / across) * n }, () => Array(across * n).fill(null))
  const panels = []
  for (let i = 0; i < pages; i++) {
    const cx = i % across,
      cy = Math.floor(i / across),
      cells = []
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const row = cy * n + y,
          col = cx * n + x
        const params = { ...base }
        for (const [a, key] of axes.entries()) {
          const digit =
            axes.length === 3 && a === 2 ? i : Math.floor((a % 2 ? row : col) / n ** Math.floor(a / 2)) % n
          params[key] = sample(key, digit / (n - 1), base)
        }
        rows[row][col] = params
        cells.push({ row, col, params })
      }
    panels.push(cells)
  }
  return { rows, panels, across }
}
export function recipe(state) {
  return { tool: 'Atmos', version: 1, ...state, rows: atlas(state).rows }
}
export function restore(data) {
  if (data?.tool !== 'Atmos' || data.version !== 1) throw Error('Choose an Atmos v1 file.')
  const { seed, params, base, axes, n } = data
  if (params) {
    check(seed, params)
    if (data.resolution !== 96) throw Error('Inspector requires 96³ samples')
    if (![-2, -1, 0, 2, 4, 8].includes(data.block)) throw Error('Invalid Gaussian block')
    return { seed, params, block: data.block }
  }
  const state = { seed, base, axes, n }
  atlas(state)
  return state
}
