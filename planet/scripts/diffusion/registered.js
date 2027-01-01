// A finite agreed region includes upstream and downstream charts. Route
// before cropping, and mark land exiting the outer perimeter as unresolved.
import { assemble } from '../../src/registered-grid.js'
import { drainage, fans, maxShift } from './drainage.js'

export function registeredRegion(n, charts, seed, edit = () => 0) {
  const { groundM, referenceM } = assemble(n, charts, ['groundM', 'referenceM'])
  const raw = Float32Array.from(groundM, (v, i) => v + edit(i % n, Math.floor(i / n)))
  if (!raw.every(Number.isFinite)) throw Error('Invalid edit')
  const flow = drainage(raw, n)
  const { weight, streams } = fans(raw, n, flow, seed)
  const heightM = raw.map(
    (h, i) => h + 0.2 * weight[i] * maxShift * Math.tanh((referenceM[i] - h) / maxShift),
  )
  const wet = Uint8Array.from(heightM, (h) => Number(h <= 0))
  const contact = new Uint8Array(n * n)
  const unresolved = new Uint8Array(n * n)
  const done = new Uint8Array(n * n)
  for (let i = 0; i < raw.length; i++) {
    const x = i % n
    if (
      (x && wet[i] !== wet[i - 1]) ||
      (x < n - 1 && wet[i] !== wet[i + 1]) ||
      (i >= n && wet[i] !== wet[i - n]) ||
      (i + n < raw.length && wet[i] !== wet[i + n])
    )
      contact[i] = 1
    let end = i
    while (!done[end] && flow.receiver[end] >= 0) end = flow.receiver[end]
    const unknown = done[end] ? unresolved[end] : Number(flow.spillM[end] > 0)
    for (let j = i; j >= 0 && !done[j]; j = flow.receiver[j]) {
      unresolved[j] = unknown
      done[j] = 1
    }
  }
  return { ...flow, raw, weight, streams, heightM, wet, contact, unresolved }
}
