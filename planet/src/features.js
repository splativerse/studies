// Conservative spherical neighbourhoods in body space. Index centres once.
// Each feature has an enclosing chord radius, including its footprint.
export function featureIndex(items, centre, radius, resolution = 32) {
  const bins = new Map()
  const cell = (v) => Math.max(0, Math.min(2 * resolution, Math.floor((v + 1) * resolution)))
  const id = (x, y, z) => (x * 256 + y) * 256 + z
  let max = 0
  for (const item of items) {
    const [x, y, z] = centre(item)
    const key = id(cell(x), cell(y), cell(z))
    if (!bins.has(key)) bins.set(key, [])
    bins.get(key).push(item)
    max = Math.max(max, radius(item))
  }
  return (up, extent = 0) => {
    const hits = []
    if (!items.length) return hits
    const d = max + extent
    const [x, y, z] = up
    function check(bin) {
      if (!bin) return
      for (const item of bin) {
        const a = centre(item)
        if ((x - a[0]) ** 2 + (y - a[1]) ** 2 + (z - a[2]) ** 2 <= (extent + radius(item)) ** 2)
          hits.push(item)
      }
    }
    if (d > 0.25) {
      for (const bin of bins.values()) check(bin)
    } else {
      const i = cell(x + d),
        j = cell(y + d),
        k = cell(z + d)
      for (let u = cell(x - d); u <= i; u++)
        for (let v = cell(y - d); v <= j; v++)
          for (let w = cell(z - d); w <= k; w++) check(bins.get(id(u, v, w)))
    }
    return hits
  }
}
