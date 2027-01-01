// Core rectangles are disjoint and use the common survey frame, even when
// their input charts are rotated or include halos. Never flood a core alone.
export function ownership(n, region, cores) {
  const { receiver, raw, areaM2, unresolved } = region
  if (!Number.isInteger(n) || n < 2 || [receiver, raw, areaM2, unresolved].some((a) => a?.length !== n * n))
    throw Error('Invalid routed region')
  const owner = new Int32Array(n * n).fill(-1)
  const balances = new Map()
  for (const { id, east, south, width, height } of cores) {
    if (
      ![id, east, south, width, height].every(Number.isInteger) ||
      id < 0 || id > 0x7fffffff || balances.has(id) ||
      east < 0 || south < 0 || width < 1 || height < 1 || east + width > n || south + height > n
    ) throw Error('Invalid owner core')
    balances.set(id, { id, localM2: 0, incomingM2: 0, outgoingM2: 0, oceanM2: 0, unresolvedM2: 0 })
    for (let y = south; y < south + height; y++)
      for (let x = east; x < east + width; x++) {
        const i = y * n + x
        if (owner[i] >= 0) throw Error('Overlapping owner cores')
        owner[i] = id
      }
  }
  if (owner.includes(-1)) throw Error('Missing owner core')

  const transfers = []
  // Keep individual links. A river can cross the same border repeatedly.
  for (let i = 0; i < receiver.length; i++) {
    const local = balances.get(owner[i])
    if (raw[i] > 0) local.localM2 += 90 ** 2
    const next = receiver[i]
    const amount = areaM2[i]
    if (next < 0) {
      if (unresolved[i]) local.unresolvedM2 += amount
      else local.oceanM2 += amount
    } else if (owner[i] !== owner[next] && amount > 0) {
      local.outgoingM2 += amount
      balances.get(owner[next]).incomingM2 += amount
      transfers.push({ from: owner[i], to: owner[next], i, next, areaM2: amount })
    }
  }
  const totals = [...balances.values()].sort((a, b) => a.id - b.id)
  for (const b of totals)
    if (b.localM2 + b.incomingM2 !== b.outgoingM2 + b.oceanM2 + b.unresolvedM2)
      throw Error('Area imbalance at owner ' + b.id)
  return { owner, transfers, totals }
}

// Extract one survey's boundary from the agreed, edited parent solve. IDs
// refer to owner cores, indices to the parent raster. Keep re-entry links.
export function surveyBoundary(n, region, cores, ids) {
  const { owner, transfers, totals } = ownership(n, region, cores)
  const inside = new Set(ids)
  if (!inside.size || totals.filter((b) => inside.has(b.id)).length !== inside.size)
    throw Error('Unknown or empty survey')
  const incoming = [], outgoing = []
  const terminal = new Int32Array(owner.length).fill(-1)
  for (const link of transfers) {
    if (inside.has(link.from) === inside.has(link.to)) continue
    if (inside.has(link.to)) {
      incoming.push(link)
      continue
    }
    let end = link.next
    while (terminal[end] < 0 && region.receiver[end] >= 0) end = region.receiver[end]
    if (terminal[end] >= 0) end = terminal[end]
    for (let j = link.next; j >= 0 && terminal[j] < 0; j = region.receiver[j]) terminal[j] = end
    outgoing.push({ ...link, end, endOwner: owner[end], unresolved: Boolean(region.unresolved[end]) })
  }
  return { incoming, outgoing }
}
