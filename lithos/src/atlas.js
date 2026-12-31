import { validateField } from './fields.js'
import { keys, fields, validate, sample, origins, worlds } from './model.js'
export function choices(axes) {
  if (axes.length === 8) return [2]
  if (axes.length === 6) return [2, 3]
  if (axes.length === 2) return [2, 3, 4, 6, 8]
  return [2, 3, 4, 5, 6]
}

// In a survey, page through every category without treating categories as
// a continuous variable. Other layouts use paired base-n digits for X and Y.
export function atlas({ axes, seed, base, n, survey = false }) {
  validate(seed, base)
  if (
    !Array.isArray(axes) ||
    ![2, 3, 6, 8].includes(axes.length) ||
    axes.some((k) => !keys.includes(k)) ||
    new Set(axes).size !== axes.length ||
    !choices(axes).includes(n)
  )
    throw Error('Invalid axes or sample count')
  if (survey && (n !== 4 || axes.length !== 2 || !['world', 'origin'].includes(axes[0])))
    throw Error('Invalid survey')
  const categories = survey ? Object.keys(axes[0] === 'world' ? worlds : origins) : []
  const pages = survey ? Math.ceil(categories.length / n) : n ** (axes.length - 2)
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
        if (survey && i * n + x >= categories.length) {
          cells.push(null)
          continue
        }
        const params = { ...base }
        for (const [a, key] of axes.entries()) {
          const digit =
            axes.length === 3 && a === 2 ? i : Math.floor((a % 2 ? row : col) / n ** Math.floor(a / 2)) % n
          params[key] = survey && a === 0 ? categories[i * n + x] : sample(key, digit / (n - 1))
        }
        rows[row][col] = params
        cells.push({ row, col, params })
      }
    panels.push(cells)
  }
  return { rows, panels, across }
}
export function recipe(state) {
  return { tool: 'Lithos', version: 1, ...state, rows: atlas(state).rows }
}
export function restore(data) {
  if (data?.tool !== 'Lithos' || data.version !== 1) throw Error('Choose a Lithos v1 file.')
  const { seed, axes, n, survey } = data
  const migrate = (p) => p && { cleavage: 50, roundness: 50, ...p }
  const params = migrate(data.params),
    base = migrate(data.base)
  if (params) {
    validate(seed, params)
    if (data.composition !== undefined) {
      if (data.deposit !== true) throw Error('Invalid field')
      validateField(seed, params, data)
    }
    if (
      data.sorting !== undefined &&
      (!Number.isFinite(data.sorting) || data.sorting < 0 || data.sorting > 100)
    )
      throw Error('Invalid sorting')
    for (const k of ['fill', 'fraction'])
      if (data[k] !== undefined && (!Number.isFinite(data[k]) || data[k] < 0 || data[k] > 100))
        throw Error('Invalid ' + k)
    if (data.secondary !== undefined) validate(seed, { ...params, material: data.secondary })
    return { seed, base: params, axes: ['form', 'exposure'], n: 4, survey: false }
  }
  const state = { seed, base, axes, n, survey: !!survey }
  atlas(state)
  return state
}
