import { tank } from '../../hydros/src/transport.js'
import { project } from './view.js'

// Project the net incoming energy flux, omitting opposing waves that cancel.
export function arrows(ctx, waves, sites, camera) {
  if (!waves) return
  ctx.lineWidth = 0.003
  ctx.strokeStyle = 'rgba(255,255,255,0.79)'
  ctx.beginPath()
  for (const { xyz } of sites) {
    const a = project(xyz, camera)
    if (!a) continue
    const w = waves.sample(...xyz)
    if (!w || w.swellJm2 < 4) continue
    const v = [w.fluxXWm, w.fluxYWm, w.fluxZWm]
    const power = Math.hypot(...v)
    if (power < w.swellJm2 * waves.speed * 0.15) continue
    const b = project(
      xyz.map((x, i) => x + (0.052 * v[i]) / power),
      camera,
    )
    if (!b) continue
    const x = b[0] - a[0],
      y = b[1] - a[1]
    ctx.moveTo(...a)
    ctx.lineTo(...b)
    for (const sign of [-1, 1]) {
      ctx.moveTo(...b)
      ctx.lineTo(b[0] - 0.37 * x + sign * 0.23 * y, b[1] - 0.37 * y - sign * 0.23 * x)
    }
  }
  ctx.stroke()
}

// One physical Hydros transect per selected site. Draw the same 12 bands
// and steady budget the exported recipe opens in the Swell lab.
export function seaProfiles(pair, site) {
  const profiles = pair.map(({ field, sites }) => {
    const recipe = field.waves?.recipe(sites[site])
    if (!recipe) return null
    const profile = tank(recipe.base, recipe.seed)
    const sea = field.waves.sample(...sites[site].xyz)
    return { profile, sea, base: recipe.base }
  })
  const peak = Math.max(0.05, ...profiles.flatMap((r) => (r ? r.profile.col.map((row) => row.hs) : [])))
  return (button, index, visible) => seaSection(button, profiles[index], visible, 50 / peak)
}

function seaSection(button, result, visible, scale) {
  const details = button.parentNode,
    canvas = details.querySelector('canvas')
  const ctx = canvas.getContext('2d')
  canvas.width = 320
  canvas.height = 160
  ctx.fillStyle = '#0f1e2b'
  ctx.fillRect(0, 0, 320, 160)
  button.disabled = !result
  const title = details.querySelector('strong')
  const label = button.previousElementSibling
  const suffix = visible ? '' : ' · far side'
  if (!result) {
    title.textContent = 'Dry ground' + suffix
    label.textContent = 'Select open liquid to inspect a wave profile.'
    return
  }
  const { sea, base, profile } = result
  const budget = profile.advance(0)
  ctx.font = '13px system-ui'
  ctx.fillStyle = '#a9bfd0'
  ctx.fillText('Hydros  ·  ' + Math.round(profile.length) + ' m transect', 12, 22)
  ctx.beginPath()
  ctx.moveTo(0, 160)
  for (let j = 0; j < profile.col.length; j++) {
    let height = 0
    for (const band of profile.bands) {
      const a = band.cells[j]
      height += a.A * Math.cos(a.phase)
    }
    ctx.lineTo((j * 320) / (profile.col.length - 1), 80 - height * scale)
  }
  ctx.lineTo(320, 160)
  ctx.fillStyle = '#196074'
  ctx.fill()
  ctx.strokeStyle = '#84eee3'
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.fillStyle = '#ecfffc'
  ctx.fillText('Outlet Hs  ' + profile.col.at(-1).hs.toFixed(2) + ' m', 12, 144)
  title.textContent =
    (base.initialIce > 99 ? 'Ice cover' : 'Regional Hs ' + sea.hsM.toFixed(2) + ' m') + suffix
  label.innerText = [
    sea.windMS.toFixed(1) + ' m/s wind · ' + Math.round(sea.fetchM / 1000) + ' km fetch',
    'Wind sea ' + sea.windSeaJm2.toFixed(1) + ' · swell ' + sea.swellJm2.toFixed(1) + ' J/m²',
    'Incoming ' + budget.incoming.toFixed(1) + ' W/m · wind +' + budget.wind.toFixed(1) + ' W/m',
    'Breaking ' + budget.breaking.toFixed(1) + ' W/m · out ' + budget.outgoing.toFixed(1) + ' W/m',
  ].join('\n')
}
