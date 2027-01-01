import { zipSync, strToU8 } from 'three/addons/libs/fflate.module.js'
import { snowChart, snowFiles, coastCentre } from './snow-chart.js'
import { snowPitchM } from './snow-placement.js'
import { tileSource } from './tiles.js'
import { terrainPoint, view } from './view.js'

const $ = (id) => document.getElementById(id)

function paint(canvas, chart, grid, scale) {
  const { heightM: h, n, wet } = chart
  canvas.width = canvas.height = n
  const ctx = canvas.getContext('2d'),
    img = ctx.createImageData(n, n)
  for (let i = 0; i < n * n; i++) {
    const dx = h[i % n === 0 ? i : i - 1] - h[i % n === n - 1 ? i : i + 1]
    const dy = h[i < n ? i : i - n] - h[i >= n * n - n ? i : i + n]
    const light = 1 + 0.36 * Math.tanh((dx + dy) / 95)
    const depth = Math.exp(Math.min(0, h[i]) / 85)
    const t = 1 - Math.exp(-grid[i] / scale)
    img.data.set(
      wet[i]
        ? [10 + 18 * depth, 32 + 37 * depth, 51 + 33 * depth, 255]
        : [(108 + 135 * t) * light, (89 + 161 * t) * light, (67 + 188 * t) * light, 255],
      4 * i,
    )
  }
  ctx.putImageData(img, 0, 0)
}

export function snowView(refresh, save) {
  let currentModel, locationKey, chart, result, params, scale, scenario
  const maps = [$('snowSupply'), $('snowPlaced')]
  const persistent = $('snowPersistent')
  function inspect(u, v) {
    const { n, wet, heightM, mass, snowKgM2, persistentSnowKgM2 } = result
    const cell = (t) => Math.max(0, Math.min(n - 1, Math.floor(t * n)))
    const x = cell(u),
      y = cell(v),
      i = y * n + x
    for (const c of maps) {
      const marker = c.nextElementSibling
      marker.style.left = ((x + 0.5) / n) * 100 + '%'
      marker.style.top = ((y + 0.5) / n) * 100 + '%'
    }
    $('snowReadout').textContent =
      'Cell ' +
      x +
      ' / ' +
      y +
      ' · ' +
      Math.round(heightM[i]) +
      ' m · ' +
      (wet[i]
        ? 'Excluded basin'
        : 'Supply ' +
          mass[i].toFixed(1) +
          ' · Placed ' +
          snowKgM2[i].toFixed(1) +
          ' · Persistent ' +
          persistentSnowKgM2[i].toFixed(1) +
          ' kg/m²')
  }
  for (const canvas of maps)
    canvas.onpointermove = (e) => {
      const box = canvas.getBoundingClientRect()
      inspect((e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height)
    }
  function right() {
    $('snowLabel').textContent = persistent.checked ? 'Survives the year' : 'Local placement'
    paint(maps[1], result, persistent.checked ? result.persistentSnowKgM2 : result.snowKgM2, scale)
  }
  persistent.onchange = () => {
    if (result) right()
  }
  $('snowTerrain').onchange = refresh
  $('snowZip').onclick = async () => {
    const { manifest, files } = snowFiles(result, params, scenario)
    for (const entry of Object.values(manifest.files)) {
      if (globalThis.crypto?.subtle) {
        const hash = await crypto.subtle.digest('SHA-256', files[entry.file])
        entry.sha256 = Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('')
      }
    }
    files['manifest.json'] = strToU8(JSON.stringify(manifest, null, 2))
    save(
      'planet-snow.zip',
      new Blob([zipSync(files, { level: 1, mtime: new Date(2020, 0, 1) })], { type: 'application/zip' }),
    )
  }
  return {
    snapshot() {
      return { terrain: $('snowTerrain').value, persistent: persistent.checked }
    },
    reset(state) {
      $('snowTerrain').value = state?.terrain === 'coast' ? 'coast' : 'local'
      persistent.checked = state?.persistent === true
      currentModel = chart = result = null
    },
    draw(p, model, field) {
      params = p
      const fixed = $('snowTerrain').value === 'coast'
      const centre = fixed ? coastCentre(p.medium) : terrainPoint(0.5, 0.5, view(p, 'right'))
      const key = [fixed, ...centre].join('/')
      if (currentModel !== model || key !== locationKey) {
        chart = snowChart(p, model.frame(0)[1].field, centre, fixed ? null : tileSource(p))
        currentModel = model
        locationKey = key
      }
      scenario = fixed ? 'coast' : 'local'
      result = chart.place(field)
      const { n, mass, wet } = result
      let peak = 0,
        land = -1
      for (let i = 0; i < mass.length; i++) {
        if (!wet[i] && (land < 0 || mass[i] > peak)) land = i
        peak = Math.max(peak, mass[i])
      }
      scale = Math.max(1, peak * 0.75)
      paint(maps[0], result, mass, scale)
      right()
      const i = land < 0 ? 0 : land
      inspect(((i % n) + 0.5) / n, (Math.floor(i / n) + 0.5) / n)
      const lat = (Math.asin(centre[1]) * 180) / Math.PI,
        lon = (Math.atan2(centre[0], centre[2]) * 180) / Math.PI
      $('snowLocation').textContent =
        (fixed ? 'Fixed relief · ' : 'B centre · ') +
        lat.toFixed(3) +
        '°, ' +
        lon.toFixed(3) +
        '° · ' +
        ((n * snowPitchM) / 1000).toFixed(2) +
        ' km square · North up'
      $('legend').textContent = peak
        ? 'Blue · excluded basin     /     Brown · exposed ground     /     White · more deposit     /     63% white at ' +
          scale.toFixed(1) +
          ' kg/m²'
        : !field.deposits
          ? 'Deposits are off. Enable estimates on B to supply this chart.'
          : land < 0
            ? 'No exposed ground in this chart.'
            : 'No solid deposits supplied to this land at the selected tick.'
      $('message').textContent = fixed
        ? 'Fixed Snow line relief for comparing climates. Terrain controls affect regional weather only.'
        : 'Uses procedural terrain at B. Select a site on the globes to move the chart.'
    },
  }
}
