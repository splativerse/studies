// Physical span is the camera width in the indicated units, or the short
// dimension for square images fitted with object-fit: contain.
export const parsecs = { pc: 1, kpc: 1e3, Mpc: 1e6, Gpc: 1e9 }
const metric = [
  ['km', 1000],
  ['m', 1],
  ['cm', 0.01],
  ['mm', 0.001],
  ['µm', 1e-6],
  ['nm', 1e-9],
]
const light = [
  ['Gly', 1e9],
  ['Mly', 1e6],
  ['kly', 1e3],
  ['ly', 1],
]
const cosmic = Object.entries(parsecs).reverse()

function format(value, unit) {
  const n = Number(value.toPrecision(3))
  return (n >= 1e5 || n < 0.001 ? n.toExponential().replace('e+', 'e') : n) + ' ' + unit
}
function preferred(value, table) {
  const [unit, scale] = table.find(([, scale]) => value >= scale) ?? table.at(-1)
  return format(value / scale, unit)
}
export function distance(value, unit) {
  if (Object.hasOwn(parsecs, unit)) {
    const pc = value * parsecs[unit]
    return preferred(pc, cosmic) + ' ≈ ' + preferred(pc * 3.261563777, light)
  }
  if (unit === 'm' || unit === 'km') return preferred(value * (unit === 'km' ? 1000 : 1), metric)
  return format(value, unit)
}

// Pick a 1, 2 or 5 multiple without rounding the actual projected length.
export function ruler(span, pixels, unit = 'm') {
  if (!(span > 0 && pixels > 0 && Number.isFinite(span) && Number.isFinite(pixels))) return null
  const target = span * Math.min(0.28, 135 / pixels)
  const decade = 10 ** Math.floor(Math.log10(target))
  const length = decade * (target >= 5 * decade ? 5 : target >= 2 * decade ? 2 : 1)
  return { length, width: (pixels * length) / span, label: distance(length, unit) }
}

const overlays = new WeakMap()
function overlay(host) {
  const bar = document.createElement('button')
  bar.type = 'button'
  bar.dataset.scaleGuide = ''
  bar.style.cssText = `all:revert;box-sizing:border-box;position:absolute;z-index:2;
    left:var(--guide-left,12px);bottom:var(--guide-bottom,12px);cursor:pointer;
    border:1px solid #ffffff30;border-radius:6px;background:#091b27ce;color:white;
    padding:5px 9px 7px;white-space:nowrap;text-align:center;pointer-events:auto;
    font:500 12px/1.3 ui-monospace,monospace;font-variant-numeric:tabular-nums`
  const text = document.createTextNode('')
  const line = document.createElement('i')
  line.style.cssText = `display:block;box-sizing:border-box;height:7px;margin:3px auto 0;
    border:solid currentColor;border-width:0 1px 2px;
    background:linear-gradient(currentColor,currentColor) center bottom/1px 3px no-repeat`
  bar.append(text, line)
  host.append(bar)
  let collapsed = false
  const state = {}
  function update() {
    const pixels = state.short ? Math.min(host.clientWidth, host.clientHeight) : host.clientWidth
    const scale = ruler(state.span, pixels, state.unit)
    bar.style.display = scale ? 'block' : 'none'
    if (!scale) return
    const label = scale.label + (state.focus ? ' at focus' : '')
    bar.title = collapsed ? 'Show scale · ' + label : 'Collapse scale · ' + label
    bar.setAttribute('aria-expanded', String(!collapsed))
    bar.setAttribute('aria-label', bar.title)
    text.data = collapsed ? '' : label
    line.style.width = (collapsed ? 18 : scale.width) + 'px'
  }
  bar.onpointerdown = (e) => e.stopPropagation()
  bar.onclick = (e) => {
    e.stopPropagation()
    collapsed = !collapsed
    update()
  }
  new ResizeObserver(update).observe(host)
  state.update = update
  overlays.set(host, state)
  return state
}

// Overlays are siblings of the render canvas. Raw maps and model exports
// never acquire a ruler. Reuse the same node across animation frames.
export function scaleGuide(host, span, unit = 'm', { short = false, focus = false } = {}) {
  const state = overlays.get(host) ?? overlay(host)
  if (span === state.span && unit === state.unit && short === state.short && focus === state.focus) return
  Object.assign(state, { span, unit, short, focus })
  state.update()
}
export function orthographicGuide(host, camera) {
  scaleGuide(host, (camera.right - camera.left) / camera.zoom)
}
