// Northern Hemisphere convention. Inputs are monthly means in °C and
// monthly precipitation totals in mm, January first.
const sum = (a) => a.reduce((n, x) => n + x, 0)
export function classify({ temp, rain }) {
  const cold = Math.min(...temp),
    hot = Math.max(...temp),
    mean = sum(temp) / 12
  const total = sum(rain),
    dry = Math.min(...rain)
  const summer = rain.slice(3, 9),
    winter = rain.slice(9).concat(rain.slice(0, 3))
  const threshold = 20 * mean + (sum(summer) >= 0.7 * total ? 280 : sum(winter) >= 0.7 * total ? 0 : 140)
  if (total < threshold) return (total < threshold / 2 ? 'BW' : 'BS') + (mean >= 18 ? 'h' : 'k')
  if (cold >= 18) return dry >= 60 ? 'Af' : dry >= 100 - total / 25 ? 'Am' : 'Aw'
  if (hot <= 10) return hot <= 0 ? 'EF' : 'ET'
  const s = Math.min(...summer) < Math.min(40, Math.max(...winter) / 3)
  const w = Math.min(...winter) < Math.max(...summer) / 10
  const pattern = s && w ? (sum(summer) < sum(winter) ? 's' : 'w') : s ? 's' : w ? 'w' : 'f'
  const warmth = hot >= 22 ? 'a' : temp.filter((t) => t > 10).length >= 4 ? 'b' : cold < -38 ? 'd' : 'c'
  return (cold > 0 ? 'C' : 'D') + pattern + warmth
}
const patterns = {
  even: [10, 9, 10, 11, 12, 13, 12, 11, 10, 11, 12, 10],
  s: [16, 14, 12, 8, 5, 2, 1, 2, 5, 9, 12, 16],
  w: [1, 1, 3, 5, 10, 17, 23, 18, 12, 6, 3, 1],
  monsoon: [3, 2, 3, 6, 11, 15, 18, 16, 12, 7, 4, 3],
}
export const climates = {}
function add(code, name, cold, hot, mm, pattern = 'even') {
  const weights = patterns[pattern]
  const temp = weights.map((_, i) => (cold + hot) / 2 - ((hot - cold) / 2) * Math.cos((i * Math.PI) / 6))
  const rain = weights.map((v) => (v * mm) / sum(weights))
  climates[code] = { code, name, temp, rain }
}
add('Af', 'Tropical rainforest', 24, 28, 2540)
add('Am', 'Tropical monsoon', 22, 29, 1950, 'monsoon')
add('Aw', 'Tropical savanna', 20, 30, 975, 'w')
add('BWh', 'Hot desert', 15, 36, 88)
add('BWk', 'Cold desert', -7, 25, 112)
add('BSh', 'Hot steppe', 14, 32, 455)
add('BSk', 'Cold steppe', -4, 25, 274)
for (const zone of ['C', 'D']) {
  for (const [season, desc] of [
    ['s', 'Dry summer'],
    ['w', 'Dry winter'],
    ['f', 'No dry season'],
  ]) {
    for (const [letter, cold, hot, label] of zone === 'C'
      ? [
          ['a', 9, 26, 'hot'],
          ['b', 5, 19, 'warm'],
          ['c', 2, 11.5, 'cool'],
        ]
      : [
          ['a', -8, 25, 'hot'],
          ['b', -12, 20, 'warm'],
          ['c', -18, 14, 'short'],
          ['d', -45, 16, 'severe winter'],
        ]) {
      const title = desc + ' · ' + (letter === 'd' ? label : label + ' summer')
      add(
        zone + season + letter,
        title,
        cold,
        hot,
        zone === 'C' ? (season === 's' ? 690 : 1100) : 550,
        season === 'f' ? 'even' : season,
      )
    }
  }
}
add('ET', 'Tundra', -21, 7, 280)
add('EF', 'Permanent ice', -37, -6, 114)
