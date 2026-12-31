import { sameHeight, shadeRadius } from './space.js'

const palette = { canopy: '#529c65', understory: '#d49539', ground: '#3caac8', rock: '#958b85' }

// This is a plan view of the exported layout, including placements that
// may be hidden underneath another plant in the oblique preview.
export function showClaims(panel, layout, result) {
  panel.hidden = !layout
  if (!layout) return
  const { roots, rocks, side } = layout
  const extra = [...(layout.grass ?? []), ...(layout.recruits ?? [])]
  const count = roots.length + extra.length
  panel.querySelector('summary').textContent =
    'Space claims · ' + count + (count === 1 ? ' plant' : ' plants')
  panel.querySelector('.extent').textContent =
    roots.length + ' original + ' + extra.length + ' added · ' + Number(side.toPrecision(3)) + ' m wide'
  const svg = panel.querySelector('svg')
  const parts = document.createDocumentFragment()
  const scale = 240 / side
  const totals = {}
  function circle(p, radius, layer, opacity, label) {
    const el = document.createElementNS(svg.namespaceURI, 'circle')
    for (const [key, value] of Object.entries({
      cx: 120 + scale * p.x,
      cy: 120 + scale * p.z,
      r: Math.max(0.7, radius * scale),
      fill: palette[layer],
      'fill-opacity': opacity,
      stroke: palette[layer],
      'stroke-width': 0.8,
    }))
      el.setAttribute(key, value)
    const title = document.createElementNS(svg.namespaceURI, 'title')
    title.textContent = label
    el.append(title)
    parts.append(el)
    return el
  }
  for (const rock of rocks) circle(rock, rock.r, 'rock', 0.72, 'Rock')
  const plants = [...roots, ...extra.map((p) => ({ ...roots[p.source], ...p }))]
  plants.sort((a, b) => b.height - a.height)
  const shortest = plants.at(-1)
  for (const p of plants) {
    if (sameHeight(shortest, p) || shadeRadius(p) * scale < 3) continue
    const zone = circle(p, shadeRadius(p), p.layer, 0.065, result.plots[p.plot].plant.name + ' · shade')
    zone.setAttribute('stroke-dasharray', '2 2')
    zone.setAttribute('class', 'shade')
  }
  for (const p of plants) {
    totals[p.layer] = (totals[p.layer] ?? 0) + 1
    const label = result.plots[p.plot].plant.name + ' · ' + p.claim.toPrecision(2) + ' m spacing radius'
    circle(p, p.claim, p.layer, 0.17, label)
    circle(p, p.r, p.layer, 1, label)
  }
  svg.replaceChildren(parts)
  totals.rock = rocks.length
  const legend = panel.querySelector('.legend')
  legend.replaceChildren()
  for (const [key, color] of Object.entries(palette)) {
    if (!totals[key]) continue
    const item = document.createElement('span')
    const dot = document.createElement('i')
    dot.style.background = color
    item.append(
      dot,
      key.charAt(0).toUpperCase() + key.slice(1) + (key === 'rock' ? 's' : '') + ' ' + totals[key],
    )
    legend.append(item)
  }
}
