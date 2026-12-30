import { stride } from './field.js'
import { size, point } from './bezier.js'
import { random } from './paint.js'

export const couplingDefaults = { coupling: 'structure', mix: 0.72, gradient: 0.55 }
export const types = ['structure', 'independent', 'sheath', 'knots']

// Each source keeps its integrated weight. The ordinary component can be
// independent, a surrounding sheath, or a compact knot embedded in the tube.
export function link(field, p) {
  const { coupling, mix, gradient } = { ...couplingDefaults, ...p }
  const seed = random(p.seed + 3057)
  const links = new Float32Array((field.sweeps.length / size) * 4)
  for (let i = 0, j = 0; i < links.length; i += 4, j += size) {
    const fraction = seed(),
      t = 0.12 + 0.76 * seed()
    if (!field.sweeps[j]) continue
    const row = (i / 4) * stride
    const mode =
      coupling !== 'structure'
        ? coupling
        : field.attachment
          ? field.attachment
          : (p.id === 'web' || p.id === 'supercluster') && field.rows[row + 13] === 1
            ? 'knots'
            : p.id === 'walls' || field.rows[row + 13] === 3 || field.rows[row + 13] === 0
              ? 'sheath'
              : field.populations && field.rows[row + 12] > field.rows[row + 10]
                ? 'knots'
                : 'independent'
    links[i] = p.kernel === 'classic' ? 0 : mode === 'independent' ? +(fraction < mix) : mix
    links[i + 1] = gradient * (t > 0.5 ? 1 : -1)
    links[i + 2] = mode === 'sheath' ? 1 : mode === 'knots' ? 2 : 0
    links[i + 3] = t
  }
  return { ...field, links }
}
// The extra ordinary rows exist only for drawing or a baked PLY. The
// recipe and raw export retain a single source index per parent.
export function compose(field) {
  const { rows, sweeps, links } = field
  if (!sweeps || !links) return field
  let extra = 0
  for (let i = 0; i < links.length; i += 4) if (links[i] > 0 && links[i] < 1) extra++
  const a = new Float32Array(rows.length + extra * stride)
  a.set(rows)
  const c = new Float32Array(sweeps.length + extra * size)
  c.set(sweeps)
  let end = rows.length
  for (let j = 0, i = 0, k = 0; j < rows.length; j += stride, i += 4, k += size) {
    const share = links[i]
    if (!share) {
      c[k] = 0
      continue
    }
    if (share === 1) continue
    a.set(rows.subarray(j, j + stride), end)
    a[j + 9] *= share
    a[end + 9] *= 1 - share
    if (links[i + 2] === 1) {
      const extraVar = 3 * c[k] ** 2
      for (const d of [3, 6, 8]) a[end + d] += extraVar
    } else {
      const pos = point(c.subarray(k, k + size), links[i + 3])
      const v = (c[k] * 0.83) ** 2
      a.set([...pos, v, 0, 0, v, 0, v], end)
    }
    end += stride
  }
  return { ...field, rows: a, sweeps: c }
}
