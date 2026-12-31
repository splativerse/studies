import { drainage, fans, maxShift } from './drainage.js'
// Sample a fixed local chart in body
// coordinates. Level and request bounds never enter the interpolation.
export function terrainPatch({ terrainId, x, y, pixels, axes, seed }, raw, id) {
  const n = 1024
  if (raw.length !== n * n || !raw.every(Number.isFinite)) throw Error('Invalid terrain patch')
  // A separable tent filter with a 64 pixel (~5.8 km) radius. Each pass
  // transposes the result, so two passes smooth along both axes.
  function box(src) {
    const dst = new Float32Array(src.length)
    for (let y = 0; y < n; y++) {
      const at = (i) => src[y * n + Math.max(0, Math.min(n - 1, i))]
      let total = 0
      for (let i = -32; i <= 32; i++) total += at(i)
      for (let x = 0; x < n; x++) {
        dst[x * n + y] = total / 65
        total += at(x + 33) - at(x - 32)
      }
    }
    return dst
  }
  const smooth = box(box(box(box(raw))))
  const residual = raw.map((v, i) => v - smooth[i])
  function sample(up, data) {
    if (axes) up = axes.map((a) => a[0] * up[0] + a[1] * up[1] + a[2] * up[2])
    if (up[2] <= 0) return null
    const u = Math.atan2(up[0], up[2]) * (2 / Math.PI) * pixels - x - 0.5
    const v = Math.atan2(-up[1], up[2]) * (2 / Math.PI) * pixels - y - 0.5
    const edge = Math.min(u, v, n - 1 - u, n - 1 - v)
    if (edge <= 0) return null
    const i = Math.floor(u),
      j = Math.floor(v),
      a = u - i,
      b = v - j
    const k = j * n + i
    const row = (r) => data[r] * (1 - a) + data[r + 1] * a
    return { height: row(k) * (1 - b) + row(k + n) * b, edge }
  }
  const patch = {
    terrainId,
    id,
    // Route once over the whole field. No dependence on the requested tile.
    estuaries() {
      const routes = drainage(raw, n)
      const { weight, streams } = fans(raw, n, routes, seed)
      return {
        terrainId,
        id: id + '/estuaries-v1',
        mouths: routes.mouths,
        stream: (up) => sample(up, streams)?.height ?? 0,
        // First combine the original profile and the Keep coast relief.
        refine(up, broad, original) {
          return (original + patch.refine(up, broad, original)) / 2
        },
        elevation(up, reference) {
          const hit = sample(up, raw)
          if (!hit) return reference
          const t = Math.min(1, hit.edge / 32)
          const w = sample(up, weight).height
          const shelf = hit.height + w * maxShift * Math.tanh((reference - hit.height) / maxShift)
          return t === 1 ? shelf : reference + (shelf - reference) * t * t * (3 - 2 * t)
        },
      }
    },
    // A separate terrain revision allows the model to redefine the shore.
    // The outer strip blends into the existing globe outside the review.
    signed: {
      terrainId,
      id: id + '/signed',
      elevation(up, original) {
        const hit = sample(up, raw)
        if (!hit) return original
        const t = Math.min(1, hit.edge / 32)
        return t === 1 ? hit.height : original + (hit.height - original) * t * t * (3 - 2 * t)
      },
    },
    refine(up, broad, original) {
      const hit = sample(up, residual)
      if (!hit) return original
      // Fade the new relief into surrounding terrain and taper towards
      // zero at sea level. Preserve submerged samples in tileSource.
      const t = Math.min(1, hit.edge / 64)
      const height = broad + (hit.height * broad) / (broad + 60)
      return original + (Math.max(0.01, height) - original) * t * t * (3 - 2 * t)
    },
  }
  return patch
}
