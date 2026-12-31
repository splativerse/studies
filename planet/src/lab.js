import { coast, region } from './region.js'
import { preset } from './model.js'
import { mountReview } from './review-app.js'
import { isChannel } from './layers.js'
import { terrainPoint, view } from './view.js'

const $ = (id) => document.getElementById(id)
export function lab(current, change, stop, refresh) {
  let inspector,
    focus,
    active = false,
    freshPlanet = true,
    waiting = false
  const holder = $('geologist')
  const shadow = holder.attachShadow({ mode: 'open' })
  const template = $('reviewTemplate')
  // The offline build inlines this template. Source development shares
  // the markup and stylesheet with the independent Geologist viewer.
  async function prepare() {
    if (!template.content.firstElementChild) {
      const html = await (await fetch('tiles.html')).text()
      const parsed = new DOMParser().parseFromString(html, 'text/html')
      template.content.append(parsed.querySelector('link[rel=stylesheet]'), parsed.querySelector('main'))
    }
    shadow.append(template.content.cloneNode(true))
    inspector = mountReview(shadow, change, (source) => {
      const match = source.terrainId === coast.terrainId
      const wasActive = !$('patchControls').hidden
      $('patchControls').hidden = !match
      if (!match) {
        $('patchMode').value = 'off'
        $('patchStatus').textContent =
          (wasActive ? 'Cached coast disengaged. ' : '') +
          (source.terrainId.includes('/relief-v1/')
            ? 'Inland slopes from the prediction are remixed at four scales. Local relief can reshape inlets. Weather uses the broad terrain.'
            : 'Procedural terrain.')
        return null
      }
      $('patchStatus').textContent = ''
      $('shelfBlend').disabled = $('patchMode').value !== 'blend'
      return region($('patchMode').value, $('shelfBlend').valueAsNumber)
    })
  }
  function switchPanel(state) {
    active = state
    $('diffusion').hidden = !state
    $('comparison').hidden = state
    holder.hidden = !state
    $('orbit').setAttribute('aria-pressed', !state)
    $('detail').setAttribute('aria-pressed', state)
    $('exports').hidden = state
    $('toGlobe').hidden = !state
    $('openPoint').hidden = state || $('detail').disabled
    $('conditions').open = state
    $('weatherKnobs').hidden = state
    $('bodyKnobs').open = !state
    $('geometry').open = state
    document.title = (state ? 'Geologist · ' : '') + 'Planet Lab · Studies'
  }
  function overview(center) {
    const p = current()
    switchPanel(false)
    if (center) {
      const [x, y, z] = inspector.position()
      const longitude = +((Math.atan2(x, z) * 180) / Math.PI).toFixed(4),
        latitude = +((Math.asin(y) * 180) / Math.PI).toFixed(4)
      focus = [x, y, z]
      $('openPoint').textContent = 'Zoom to selection ↗'
      change({
        ...p,
        longitude,
        latitude,
        longitudeB: longitude,
        latitudeB: latitude,
        layer: inspector.channel() || 'surface',
      })
    }
    refresh()
  }
  async function open(options = {}) {
    if (waiting || $('detail').disabled) return
    stop()
    waiting = true
    try {
      if (!inspector) await prepare()
      switchPanel(true)
      const p = current()
      if (options.diffusion) $('patchMode').value = 'blend'
      inspector.update(p, { channel: isChannel(p.layer) ? p.layer : '', fresh: freshPlanet, ...options })
      freshPlanet = false
    } catch (e) {
      switchPanel(false)
      $('message').textContent = e.message
      throw e
    } finally {
      waiting = false
    }
  }
  $('demoCoast').onclick = () => {
    focus = null
    $('patchMode').value = 'blend'
    inspector.update(
      { ...preset('Snow line'), geology: 'plates', layer: 'surface', detailPct: 0 },
      { diffusion: true, channel: '' },
    )
  }
  $('patchMode').onchange = $('shelfBlend').onchange = () => inspector.update(current())
  $('shelfBlend').oninput = (e) => (e.target.nextElementSibling.value = e.target.value + '%')
  $('detail').onclick = () => {
    if (!active) open()
  }
  $('orbit').onclick = () => {
    if (active) overview(false)
  }
  $('toGlobe').onclick = () => overview(true)
  $('openPoint').onclick = () => open({ up: focus ?? terrainPoint(0.5, 0.5, view(current(), 'right')) })
  const link = document.querySelector('#study-nav [data-study=geologist]')
  if (link)
    link.onclick = (e) => {
      if (!e.metaKey && !e.ctrlKey && !$('detail').disabled) {
        e.preventDefault()
        open()
      }
    }
  return {
    open,
    snapshot() {
      if (!active) return undefined
      return { ...inspector.snapshot(), patch: $('patchMode').value, shelf: $('shelfBlend').valueAsNumber }
    },
    async restore(saved) {
      if (!saved || $('detail').disabled) {
        if (active) switchPanel(false)
        $('patchMode').value = 'off'
        refresh()
        return
      }
      $('patchMode').value = ['raw', 'locked', 'blend'].includes(saved.patch) ? saved.patch : 'off'
      $('shelfBlend').value = Number.isInteger(saved.shelf) ? saved.shelf : 20
      $('shelfBlend').nextElementSibling.value = $('shelfBlend').value + '%'
      await open({ saved })
    },
    selected() {
      return focus?.slice().reverse()
    },
    point(up) {
      focus = up
      $('openPoint').textContent = 'Zoom to selection ↗'
    },
    reset(newWorld = false) {
      freshPlanet ||= newWorld
      focus = null
      $('openPoint').textContent = 'Zoom to B centre ↗'
    },
    update(p, fresh) {
      if (!active) {
        freshPlanet ||= fresh
        return false
      }
      if ($('detail').disabled) {
        switchPanel(false)
        return false
      }
      inspector.update(p, { fresh })
      freshPlanet = false
      return true
    },
  }
}
