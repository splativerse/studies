export const specialForms = ['Basal rosette', 'Pinnate fern', 'Cushion', 'Kelp']

// Reference organ length in cm, width / length, maximum leafy shoot in m,
// number of laterals and blades per lateral, and foliage architecture.
export const foliage = {
  Automatic: null,
  Broadleaf: [8, 0.58, 0.59, 5, 6],
  Birch: [5, 0.72, 0.46, 6, 8],
  Oak: [5.2, 0.43, 0.43, 6, 9],
  Laurel: [8, 0.38, 0.62, 6, 7],
  Tropical: [18, 0.48, 1.1, 7, 6],
  Teak: [28, 0.59, 1.04, 5, 4],
  Acacia: [3.5, 0.42, 0.38, 7, 10],
  Baobab: [9, 0.26, 0.76, 5, 7, 'palmate'],
  'Octopus tree': [7, 0.055, 0.16, 3, 12],
  Bamboo: [10, 0.13, 0.42, 4, 6],
  'Fan palm': [110, 1.86, 0, 0, 0, 'fan'],
  Fir: [3.5, 0.06, 0.94, 12, 5, 'needle'],
  Pine: [17, 0.012, 0.86, 9, 9, 'needle'],
  Larch: [2.7, 0.05, 0.55, 10, 6, 'needle'],
  Sequoia: [0.45, 0.26, 2.9, 15, 4, 'needle'],
  'Douglas fir': [2.5, 0.06, 1.65, 13, 5, 'needle'],
  'Small leaf': [2, 0.32, 0.1, 3, 6],
  'Coconut palm': [440, 0.28, 0, 0, 0, 'fan'],
}

export function foliageModel(p, env) {
  if (specialForms.includes(p.extension)) return null
  if (!p.blade || env.submerged > 0.5) return null
  const automatic = p.extension === 'Upright' && p.support >= 55 && p.stature >= 1
  const name =
    p.foliage === 'Automatic' || !p.foliage
      ? automatic
        ? p.blade < 30
          ? p.habit >= 75
            ? 'Fir'
            : 'Small leaf'
          : 'Broadleaf'
        : null
      : p.foliage
  if (!name || (foliage[name]?.[5] === 'fan' && p.extension !== 'Upright')) return null
  const [cm, width, shoot, branches, leaves, kind = 'broad'] = foliage[name]
  const length = (cm / 100) * (0.87 + 0.13 * env.water)
  const twig = Math.min(shoot, env.reach * 0.09)
  return { name, length, width, twig, branches, leaves, kind }
}
