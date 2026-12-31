// Draw the exported vector layer itself, with no elevation underlay.
const style = {
  contact: ['Plate contact', '#9996be', 1],
  coast: ['Shoreline', '#b6dce3', 1.4],
  plain: ['Broad basin', '#93a7e7', 1.5],
  sheet: ['Volcanic sheet 100 m', '#ffb843', 1.2],
  basalt: ['Basalt 100 m', '#feaf85', 1.2],
  retreat: ['Scour 50 m', '#41c0aa', 1.4],
  uplift: ['Uplift 500 m', '#faa859', 1.5],
  collision: ['Super uplift 750 m', '#ff735c', 2],
  basin: ['Fill 200 m', '#e7d67c', 1.6],
  fracture: ['Fracture', '#91fff6', 1.25],
  gorge: ['Gorge', '#57bafa', 2.2],
  impact: ['Impact', '#d6f2ff', 1.2],
  vent: ['Vent', '#ff7851', 1],
}

const xy = ([lon, lat]) => [(lon + 180) * 4, (90 - lat) * 4]
function element(parent, name, attrs) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', name)
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v)
  parent.append(el)
  return el
}
export function showMap(map, select, root = document) {
  const $ = (id) => root.getElementById(id)
  const svg = $('vectors')
  svg.replaceChildren()
  $('keys').replaceChildren()
  for (let i = 0; i <= 1440; i += 120) element(svg, 'line', { x1: i, x2: i, y1: 0, y2: 720 })
  for (let j = 0; j <= 720; j += 120) element(svg, 'line', { x1: 0, x2: 1440, y1: j, y2: j })
  const message = map.features.length + ' features · Select a point on the map to open its terrain.'
  const info = $('featureInfo')
  info.textContent = message
  for (const [kind, [label, color, width]] of Object.entries(style)) {
    const records = map.features.filter((f) => f.properties.kind === kind)
    if (!records.length) continue
    const group = element(svg, 'g', { stroke: color, 'stroke-width': width, fill: 'none', 'data-kind': kind })
    const button = document.createElement('button')
    button.textContent = label + '  ' + records.length
    button.style.setProperty('--key', color)
    button.setAttribute('aria-pressed', 'true')
    button.onclick = () => {
      group.style.display = group.style.display ? '' : 'none'
      button.setAttribute('aria-pressed', String(!group.style.display))
    }
    $('keys').append(button)
    for (const { geometry: g, id, properties: p } of records) {
      let shape
      if (g.type === 'Point') {
        const [x, y] = xy(g.coordinates)
        shape =
          kind === 'vent'
            ? element(group, 'path', { d: 'M' + x + ' ' + (y - 4) + 'l3.5 6h-7Z', fill: color })
            : element(group, 'circle', {
                cx: x,
                cy: y,
                r: Math.max(records.length > 2000 ? 1.25 : 2.7, (p.rimM / map.radiusM) * 230),
              })
      } else {
        const paths = g.type === 'MultiLineString' ? g.coordinates : [g.coordinates]
        const d = paths
          .map(
            (line) =>
              'M' +
              line
                .map((pt) =>
                  xy(pt)
                    .map((v) => v.toFixed(2))
                    .join(' '),
                )
                .join('L'),
          )
          .join('')
        shape = element(group, 'path', { d })
      }
      if (p.buried) shape.setAttribute('opacity', 1 - 0.8 * p.buried)
      if (kind === 'impact' || kind === 'vent')
        shape.onclick = (e) => {
          e.stopPropagation()
          select(null, p.event, kind === 'vent' ? Number(id.split('/')[1]) : undefined)
        }
      shape.onpointerenter = () => {
        const values = Object.entries(p)
          .filter(([k]) => k !== 'kind' && k !== 'lobes' && k !== 'shield')
          .map(([k, v]) => k + ' ' + (typeof v === 'number' ? +v.toFixed(2) : v))
        info.textContent = [id, ...values].join(' · ')
      }
      shape.onpointerleave = () => {
        info.textContent = message
      }
    }
  }
  svg.onclick = (e) => {
    const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse())
    const lon = (q.x / 720 - 1) * Math.PI,
      lat = (0.5 - q.y / 720) * Math.PI
    select([Math.sin(lon) * Math.cos(lat), Math.sin(lat), Math.cos(lon) * Math.cos(lat)])
  }
  $('geojson').onclick = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(map)], { type: 'application/geo+json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'geology.geojson'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}
