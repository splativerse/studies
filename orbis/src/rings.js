// Classical fluid limit in units of the primary's radius. Debris that
// spreads beyond this limit may aggregate. No orbital capture is inferred.
export function disk({ density, source, amount, grain, pass, bound, time, life }) {
  const limit = 2.44 * Math.cbrt(density / grain)
  const reason =
    source === 'tides' && pass <= 1
      ? 'Surface encounter'
      : source === 'tides' && pass >= limit
        ? 'Outside tidal limit'
        : limit <= 1.1
          ? 'No space above the surface'
          : !amount
            ? 'No ejecta'
            : !bound
              ? 'No bound debris'
              : ''
  const initial = reason ? 0 : (amount * bound) / 100
  const mass = initial * Math.exp(-time / life)
  return { limit, initial, mass, removed: initial - mass, unbound: amount - initial, reason }
}
