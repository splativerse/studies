import { channels, defaults } from './bake.js'
const labels = {
  albedo: 'Albedo',
  normal: 'Normal',
  roughness: 'Roughness',
  height: 'Height',
  ao: 'Occlusion',
}
const sliders = {
  warp: 'Broad warp',
  drift: 'Wavelet drift',
  medium: 'Mid detail',
  fine: 'Fine detail',
  relief: 'Relief',
}
const css = `
#textures,#sampleTextures{width:100%;margin-top:8px}
#pbr{width:min(94vw,920px);max-width:none;max-height:94dvh;padding:20px;color:var(--ink);background:var(--paper)}
#pbr .p-row{display:flex;align-items:center;justify-content:space-between;gap:7px;margin:0 0 12px}
#pbr .p-row>*{min-width:0}
#pbr h2{font:normal 27px Georgia,serif;letter-spacing:-.6px;margin:0}
#pbr .p-grid{display:grid;grid-template-columns:minmax(0,1fr) 280px;gap:22px}
#pbr button,#pbr select,#pbr input[type=number]{font:inherit;font-size:13px;height:34px;padding:4px 9px;margin:0}
#pbr select{max-width:100%;width:100%}
#pbr label{display:block;font-size:13px;margin:0}
#pbr input[type=range]{display:block;width:100%;margin:4px 0 12px}
#pbr input[type=number]{width:115px}
#pbr small{font-size:12px;display:block;color:var(--muted);line-height:1.45}
#pbr output{float:right;color:var(--muted)}
#pbr canvas{display:block;width:100%;aspect-ratio:1;border-radius:6px;background:var(--line)}
#pbr #p-view{touch-action:none;cursor:crosshair}
#pbr #p-tabs{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px;margin:10px 0}
#pbr #p-tabs button{height:auto;padding:3px;font-size:11px;display:block;text-align:center}
#pbr #p-tabs canvas{aspect-ratio:1.75;object-fit:cover;margin-bottom:5px;border-radius:3px}
#pbr button[aria-pressed=true]{box-shadow:0 0 0 2px var(--ink)}
#pbr .p-line{margin:14px 0;border-top:1px solid var(--line)}
#pbr #p-status{min-height:21px}
#pbr #p-all{width:100%}
@media(max-width:760px){#pbr{padding:12px}#pbr .p-grid{grid-template-columns:minmax(0,1fr);gap:8px}#pbr #p-tabs button{font-size:10px;padding:2px 0}#pbr #p-tabs{gap:3px}#pbr h2{font-size:22px}}
`
const html = `
<div class="p-row"><h2>Seamless materials</h2><button id="p-close" aria-label="Close materials">Close</button></div>
<div class="p-grid"><div>
<div class="p-row"><select id="p-kind" aria-label="Material"></select><button id="p-repeat" aria-pressed="false">2×2</button></div>
<canvas id="p-view" width="512" height="512" aria-label="Material preview"></canvas>
<div id="p-tabs">${channels.map((c) => '<button data-map="' + c + '"><canvas width="90" height="90"></canvas>' + labels[c] + '</button>').join('')}</div>
<div class="p-row"><button id="p-lit" aria-pressed="true">Relight</button><small id="p-info">Drag on the tile to move the light.</small></div>
</div><div>
<div class="p-row"><label for="p-seed">Tile seed</label><input id="p-seed" type="number" min="0" max="4294967295" required><button id="p-roll">Shuffle</button></div>
<div class="p-line"></div>
<div class="p-row"><b>Wavelet deformation</b><button id="p-reset">Reset</button></div>
${Object.keys(sliders)
  .map(
    (k) =>
      '<label>' +
      sliders[k] +
      '<output id="p-out-' +
      k +
      '"></output><input id="p-' +
      k +
      '" type="range" min="0" max="' +
      (k === 'warp' || k === 'drift' ? 100 : 200) +
      '"></label>',
  )
  .join('')}
<small>Warp bends the whole tile. Drift shifts each detail band separately. Normals and occlusion follow the new relief.</small>
<div class="p-line"></div>
<div class="p-row"><label for="p-size">Export size</label><select id="p-size" style="width:auto"><option value="256">256 px</option><option value="512" selected>512 px</option><option value="1024">1024 px</option></select></div>
<div class="p-row"><button id="p-png">Albedo PNG</button><button id="p-zip" class="primary">Five maps · ZIP</button></div>
<button id="p-all"></button>
<small id="p-status" role="status"></small>
<small>Albedo in sRGB · data maps in linear space · tangent normals +Y. The ZIP includes the seed and recipe. Apply height only when needed.</small>
</div></div>`

function bitmap(data, n) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = n
  canvas.getContext('2d').putImageData(new ImageData(data, n, n), 0, 0)
  return canvas
}
function png(canvas) {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(Error('PNG encoding failed')))),
  )
}
function save(file, name) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
// A movable white key, soft ambient term and roughness-dependent highlight.
// Only the preview sees this lighting.
function shade(maps, x, y, metalness = 0) {
  const { albedo, normal, roughness, ao } = maps
  const img = new Uint8ClampedArray(albedo.length)
  const len = Math.hypot(x, y, 0.63)
  const lx = x / len,
    ly = y / len,
    lz = 0.63 / len
  const half = Math.sqrt(2 + 2 * lz)
  for (let i = 0; i < img.length; i += 4) {
    const nx = normal[i] / 127.5 - 1,
      ny = normal[i + 1] / 127.5 - 1,
      nz = normal[i + 2] / 127.5 - 1
    const ndl = Math.max(0, lx * nx + ly * ny + lz * nz)
    const ndh = Math.min(1, (ndl + nz) / half)
    const a = Math.max(0.025, (roughness[i] / 255) ** 4)
    const spec = (ndl * 0.31 * a) / (1 + ndh * ndh * (a - 1)) ** 2
    const ambient = (0.34 * ao[i]) / 255
    for (let k = 0; k < 3; k++) {
      const c = albedo[i + k] / 255
      img[i + k] =
        255 * Math.sqrt(c * c * (ambient + 1.23 * ndl * (1 - metalness)) + spec * (0.045 + metalness * c * c))
    }
    img[i + 3] = 255
  }
  return img
}

export function materials(zipSync) {
  const style = document.createElement('style')
  style.textContent = css
  document.head.append(style)
  const dialog = document.createElement('dialog')
  dialog.id = 'pbr'
  dialog.setAttribute('aria-label', 'Seamless materials')
  dialog.innerHTML = html
  document.body.append(dialog)
  const $ = (key) => dialog.querySelector('#p-' + key)
  const buttons = [...dialog.querySelectorAll('[data-map]')]
  const view = $('view'),
    ctx = view.getContext('2d')
  const source =
    typeof MATERIAL_WORKER === 'undefined'
      ? null
      : URL.createObjectURL(new Blob([MATERIAL_WORKER], { type: 'text/javascript' }))
  let worker,
    rejectPending,
    timer,
    revision = 0
  let recipes, initialSeed, seed, seeds, active, controls, preview, map, repeat, busy, light
  function stop() {
    clearTimeout(timer)
    worker?.terminate()
    worker = null
    rejectPending?.(new Error('Cancelled'))
    rejectPending = null
  }
  function render(recipe, n, tileSeed) {
    return new Promise((resolve, reject) => {
      worker ??= source ? new Worker(source) : new Worker('../materials/worker.js', { type: 'module' })
      rejectPending = reject
      worker.onmessage = ({ data }) => {
        rejectPending = null
        resolve(data)
      }
      worker.onerror = () => {
        rejectPending = null
        stop()
        reject(Error('Texture generation failed'))
      }
      worker.postMessage({ recipe, n, seed: tileSeed, controls })
    })
  }
  function paint() {
    if (!preview) return
    const tile = bitmap(map ? preview[map] : shade(preview, ...light, active.metalness), 512)
    const size = repeat ? 256 : 512
    for (let y = 0; y < 512; y += size)
      for (let x = 0; x < 512; x += size) ctx.drawImage(tile, x, y, size, size)
  }
  function select(key) {
    map = key
    $('lit').ariaPressed = String(!key)
    for (const b of buttons) b.ariaPressed = String(b.dataset.map === key)
    $('info').textContent = key
      ? labels[key] + ' · ' + (key === 'albedo' ? 'sRGB' : 'linear')
      : 'Drag on the tile to move the light.'
    $('png').textContent = labels[key || 'albedo'] + ' PNG'
    paint()
  }
  function lock(value) {
    busy = value
    for (const el of dialog.querySelectorAll('input,select,button')) el.disabled = value
    $('close').disabled = false
  }
  function update(delay = 0) {
    stop()
    const rev = ++revision
    preview = null
    for (const k in controls) {
      $(k).value = controls[k]
      $('out-' + k).textContent = controls[k] + '%'
    }
    seeds.set(active, seed)
    $('seed').value = seed
    $('status').textContent = 'Generating preview…'
    for (const k of ['png', 'zip', 'all']) $(k).disabled = true
    timer = setTimeout(async () => {
      try {
        const result = await render(active, 512, seed)
        if (rev !== revision) return
        preview = result
        for (const b of buttons)
          b.firstChild.getContext('2d').drawImage(bitmap(result[b.dataset.map], 512), 0, 0, 90, 90)
        paint()
        $('status').textContent = '512 px preview'
        lock(false)
      } catch (e) {
        if (rev === revision) $('status').textContent = e.message
      }
    }, delay)
  }
  async function download(mode) {
    if (!preview || busy) return
    lock(true)
    const rev = revision,
      n = +$('size').value
    const entries = mode === 'all' ? recipes : [active]
    const files = {},
      manifest = {
        version: 1,
        size: n,
        controls,
        channels,
        albedo: 'sRGB',
        data: 'linear',
        normal: 'tangent +Y',
        tiles: [],
      }
    try {
      for (const [index, recipe] of entries.entries()) {
        const tileSeed = seeds.get(recipe) ?? recipe.seed ?? initialSeed
        const name = recipe.kind + '-' + tileSeed
        $('status').textContent = 'Preparing ' + (index + 1) + ' of ' + entries.length + '…'
        const data = n === 512 && recipe === active ? preview : await render(recipe, n, tileSeed)
        if (rev !== revision) return
        const dir = mode === 'all' ? String(index + 1) + '-' + name + '/' : ''
        manifest.tiles.push({
          dir,
          recipe,
          seed: tileSeed,
          displacementPerTile: (recipe.depth * controls.relief) / 100,
        })
        for (const channel of mode === 'png' ? [map || 'albedo'] : channels) {
          const blob = await png(bitmap(data[channel], n))
          if (rev !== revision) return
          if (mode === 'png') save(blob, name + '-' + channel + '.png')
          else files[dir + channel + '.png'] = new Uint8Array(await blob.arrayBuffer())
        }
        if (rev !== revision) return
      }
      if (mode !== 'png') {
        files['recipe.json'] = new TextEncoder().encode(JSON.stringify(manifest, null, 2))
        const zip = zipSync(files, { level: 0, mtime: new Date(2000, 0, 1) })
        save(
          new Blob([zip], { type: 'application/zip' }),
          (mode === 'all' ? 'collection-' + initialSeed : active.kind + '-' + seed) + '.zip',
        )
      }
      $('status').textContent = 'Exported at ' + n + ' px'
    } catch (e) {
      if (rev === revision) $('status').textContent = e.message
    } finally {
      if (rev === revision) lock(false)
    }
  }
  for (const k of ['png', 'zip', 'all']) $(k).onclick = () => download(k)
  for (const b of buttons) b.onclick = () => select(b.dataset.map)
  $('lit').onclick = () => select(null)
  $('repeat').onclick = () => {
    repeat = !repeat
    $('repeat').ariaPressed = String(repeat)
    paint()
  }
  $('close').onclick = () => dialog.close()
  dialog.onclose = () => {
    revision++
    stop()
    preview = null
  }
  $('reset').onclick = () => {
    controls = { ...defaults }
    seed = active.seed ?? initialSeed
    update()
  }
  $('roll').onclick = () => {
    seed = crypto.getRandomValues(new Uint32Array(1))[0]
    update()
  }
  $('seed').onchange = () => {
    if ($('seed').validity.valid) seed = +$('seed').value
    update()
  }
  $('kind').onchange = () => {
    active = recipes[+$('kind').value]
    seed = seeds.get(active) ?? active.seed ?? initialSeed
    update()
  }
  for (const k in sliders)
    $(k).oninput = () => {
      controls[k] = +$(k).value
      update(90)
    }
  function move(e) {
    const b = view.getBoundingClientRect()
    light = [(2 * (e.clientX - b.left)) / b.width - 1, 1 - (2 * (e.clientY - b.top)) / b.height]
    select(null)
  }
  view.onpointerdown = (e) => {
    if (!busy) {
      view.setPointerCapture(e.pointerId)
      move(e)
    }
  }
  view.onpointermove = (e) => {
    if (!busy && view.hasPointerCapture(e.pointerId)) move(e)
  }
  return (list, inputSeed) => {
    recipes = list
    initialSeed = inputSeed
    seeds = new Map()
    lock(false)
    $('kind').replaceChildren(...list.map((r, i) => new Option(r.label, i)))
    $('all').hidden = list.length === 1
    $('all').textContent = 'Collection · ' + list.length + ' materials ↓'
    active = list[0]
    seed = active.seed ?? inputSeed
    controls = { ...defaults }
    light = [-0.6, 0.62]
    repeat = false
    $('repeat').ariaPressed = 'false'
    for (const c of dialog.querySelectorAll('canvas')) c.getContext('2d').clearRect(0, 0, c.width, c.height)
    select(null)
    dialog.showModal()
    dialog.scrollTop = 0
    update()
  }
}
