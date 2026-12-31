import { scaleGuide } from '../scale.js'
import { zipSync } from 'three/addons/libs/fflate.module.js'
import { plateStyles } from './plates.js'
import { litterStyles } from './litter.js'
import { blendGround } from './ground.js'
import { studio } from './preview.js'
import { channelInfo, channels, defaults, displacementPerTile } from './bake.js'
const bands = {
  octaves: ['Octaves', 1, 7, 1, ''],
  persistence: ['Persistence', 0, 100],
  lacunarity: ['Lacunarity', 1.5, 3, 0.1, '×'],
  strength: ['Variation strength', 0, 100],
}
const wavelets = {
  warp: ['Broad warp', 0, 100],
  drift: ['Wavelet drift', 0, 100],
  medium: ['Mid detail', 0, 200],
  fine: ['Fine detail', 0, 200],
  relief: ['Relief', 0, 200],
}
const sliders = { ...bands, ...wavelets }
function ranges(group) {
  return Object.entries(group)
    .map(
      ([k, [label, min, max, step = 1]]) =>
        '<label>' +
        label +
        '<output id="p-out-' +
        k +
        '"></output><input id="p-' +
        k +
        '" type="range" min="' +
        min +
        '" max="' +
        max +
        '" step="' +
        step +
        '"></label>',
    )
    .join('')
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
#pbr #p-all,#pbr #p-set{width:100%;margin:0 0 6px}
#pbr #p-scene{touch-action:none;background:var(--line);cursor:grab}
#pbr [hidden]{display:none!important}
#pbr #p-mix{margin:12px 0;padding:10px 12px;border:1px solid var(--line);border-radius:8px}
#pbr #p-mix input{margin:1px 0 6px}
#pbr #p-mix summary{cursor:pointer;font-size:14px;margin-bottom:5px}
#pbr #p-world{flex-shrink:0;padding-inline:9px}
#pbr #p-tools{max-height:82dvh;overflow:auto;padding:3px}
@media(max-width:760px){#pbr #p-world{flex-shrink:0;padding-inline:9px}
#pbr #p-tools{max-height:none;overflow:visible}}
@media(max-width:760px){#pbr{padding:12px}#pbr .p-grid{grid-template-columns:minmax(0,1fr);gap:8px}#pbr #p-tabs button{font-size:10px;padding:2px 0}#pbr #p-tabs{gap:3px}#pbr h2{font-size:22px}}
`
const html = `
<div class="p-row"><h2>Seamless materials</h2><button id="p-close" aria-label="Close materials">Close</button></div>
<div class="p-grid"><div>
<div class="p-row"><select id="p-kind" aria-label="Material"></select><button id="p-world" aria-pressed="true" title="Compare world-space patch blending with a repeating grid">World blend</button><button id="p-repeat" aria-pressed="false">2×2</button></div>
<div style="position:relative"><canvas id="p-scene" hidden aria-label="Orbit the sample with its ground material"></canvas>
<canvas id="p-view" width="512" height="512" aria-label="Material preview"></canvas></div>
<div id="p-tabs">${channels.map((c) => '<button data-map="' + c + '"><canvas width="90" height="90"></canvas>' + channelInfo[c].label + '</button>').join('')}</div>
<div class="p-row"><button id="p-arrange" aria-pressed="false">3D sample</button><button id="p-lit" aria-pressed="true">Relight</button><small id="p-info">Drag on the tile to move the light.</small></div>
</div><div id="p-tools">
<div id="p-settings"></div>
<div class="p-row"><label for="p-seed">Tile seed</label><input id="p-seed" type="number" min="0" max="4294967295" required><button id="p-roll">Shuffle</button></div>
<div id="p-patterns"></div>
<details id="p-mix" open><summary>Ground mix</summary><div id="p-parts"></div>
<button id="p-blend">Mix in ground…</button><input id="p-file" type="file" accept=".json" hidden>
<small>Choose recipe.json from another ground ZIP. Reset restores this sample.</small></details>
<div class="p-line"></div>
<div class="p-row"><b>Surface variation</b><button id="p-reset">Reset</button></div>
${ranges(bands)}
<small>Octaves add finer patterns. Persistence sets their strength and lacunarity sets their frequency ratio. World blend adds variation across tiles.</small>
<div class="p-line"></div>
<div class="p-row"><b>Wavelet deformation</b></div>
${ranges(wavelets)}
<small>Warp bends the whole tile. Drift shifts each detail band separately. Normals and occlusion follow the new relief.</small>
<div class="p-line"></div>
<div class="p-row"><label for="p-size">Export size</label><select id="p-size" style="width:auto"><option value="256">256 px</option><option value="512" selected>512 px</option><option value="1024">1024 px</option></select></div>
<div class="p-row"><button id="p-png">Albedo PNG</button><button id="p-zip" class="primary">Five maps · ZIP</button></div>
<button id="p-set">3 matching ground tiles · ZIP</button>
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
export function materials(workerURL = '../materials/worker.js') {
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
  let useWorld = true
  let create, world, arranged, started, original, plan, layoutKey
  function viewMode(enabled) {
    arranged = enabled
    $('scene').hidden = !enabled
    view.hidden = enabled
    $('arrange').ariaPressed = String(enabled)
    $('world').hidden = !enabled
    $('repeat').hidden = enabled
    if (enabled) {
      map = null
      $('png').textContent = 'Albedo PNG'
      $('lit').ariaPressed = 'false'
      for (const b of buttons) b.ariaPressed = 'false'
      if (!started) {
        world.set((Group) => create(Group, active))
        started = true
      }
      $('info').textContent = 'Drag to orbit · scroll to zoom'
      if (preview) world.paint(preview, active, controls, seed, useWorld)
    }
  }
  function mixture() {
    const parts = active.mix
    $('mix').hidden = $('set').hidden = !parts
    $('arrange').hidden = !(create && active.kind === 'ground')
    $('parts').replaceChildren()
    const patterns = $('patterns')
    patterns.replaceChildren()
    function menu(id, label, options, value, change) {
      const row = document.createElement('div')
      row.className = 'p-row'
      const title = document.createElement('label')
      const select = document.createElement('select')
      select.id = title.htmlFor = 'p-' + id
      title.textContent = label
      title.style.flexShrink = '0'
      for (const [key, name] of Object.entries(options)) select.add(new Option(name, key))
      select.value = value
      select.onchange = () => {
        change(select.value)
        update()
      }
      row.append(title, select)
      patterns.append(row)
    }
    if (active.litter?.length)
      menu('litter', 'Litter', litterStyles, active.litterStyle ?? 'pockets', (v) => (active.litterStyle = v))
    const stones = parts ? parts.map((c) => c.recipe) : [active]
    const eligible = stones.filter((r) => r.plates !== undefined)
    if (eligible.length) {
      const values = new Set(eligible.map((r) => r.plates))
      const styles = values.size === 1 ? plateStyles : { ...plateStyles, mixed: 'Mixed by rock' }
      const initial = eligible.map((r) => r.plates)
      menu('plates', 'Rock', styles, values.size === 1 ? eligible[0].plates : 'mixed', (v) => {
        eligible.forEach((r, i) => (r.plates = v === 'mixed' ? initial[i] : v))
      })
    }
    if (!parts) return
    $('mix').querySelector('summary').textContent =
      'Ground mix · ' + Number(active.tileMeters.toPrecision(4)) + ' m per tile'
    const rows = []
    function slider(id, label, max, value, onchange) {
      const el = document.createElement('label')
      el.append(label)
      const output = document.createElement('output')
      const input = document.createElement('input')
      input.type = 'range'
      input.id = 'p-' + id
      input.max = max
      input.value = value
      input.oninput = () => {
        onchange(+input.value)
        sync()
        update(120)
      }
      el.append(output, input)
      $('parts').append(el)
      return { output, input }
    }
    function sync() {
      for (const [i, r] of rows.entries()) {
        const v = +(100 * parts[i].weight).toFixed(1)
        r.input.value = v
        r.output.textContent = v + '%'
      }
      patches.output.textContent = active.patches
      if (litter) litter.output.textContent = active.count
    }
    if (parts.length > 1)
      parts.forEach(({ recipe }, i) => {
        rows.push(
          slider('weight-' + (i + 1), recipe.label, 100, 0, (v) => {
            const other = parts.reduce((sum, p, k) => (k === i ? sum : sum + p.weight), 0)
            for (const [k, p] of parts.entries())
              p.weight =
                k === i ? v / 100 : (1 - v / 100) * (other > 1e-9 ? p.weight / other : 1 / (parts.length - 1))
          }),
        )
      })
    const patches = slider('patches', 'Patch frequency', 16, active.patches, (v) => (active.patches = v))
    patches.input.min = 1
    const litter = active.litter.length
      ? slider('count', 'Litter groups', 600, active.count, (v) => (active.count = v))
      : null
    sync()
  }
  function stop() {
    clearTimeout(timer)
    worker?.terminate()
    worker = null
    rejectPending?.(new Error('Cancelled'))
    rejectPending = null
  }
  function render(recipe, n, tileSeed) {
    return new Promise((resolve, reject) => {
      worker ??= source ? new Worker(source) : new Worker(workerURL, { type: 'module' })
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
    scaleGuide(view.parentElement, (active.tileMeters ?? 0) * (repeat ? 2 : 1))
    if (!map) {
      const lit = world.relight(preview, active, seed, light, repeat ? 2 : 1)
      ctx.drawImage(lit, 0, 0, 512, 512)
      return
    }
    const tile = bitmap(preview[map], 512)
    const size = repeat ? 256 : 512
    for (let y = 0; y < 512; y += size)
      for (let x = 0; x < 512; x += size) ctx.drawImage(tile, x, y, size, size)
  }
  function select(key) {
    if (arranged) viewMode(false)
    map = key
    $('lit').ariaPressed = String(!key)
    for (const b of buttons) b.ariaPressed = String(b.dataset.map === key)
    $('info').textContent = key
      ? channelInfo[key].label + ' · ' + channelInfo[key].space
      : 'Drag on the tile to move the light.'
    $('png').textContent = channelInfo[key || 'albedo'].label + ' PNG'
    paint()
  }
  function lock(value) {
    busy = value
    for (const el of dialog.querySelectorAll('input,select,button')) el.disabled = value
    $('close').disabled = false
  }
  function replan() {
    if (!plan || !active.geology) return
    const key = JSON.stringify([seed, active.patches, active.mix.map((c) => c.weight)])
    if (key === layoutKey) return
    active.layout = plan(active, seed)
    layoutKey = key
    if (started) world.set((Group) => create(Group, active))
  }
  function update(delay = 0) {
    stop()
    const rev = ++revision
    preview = null
    for (const k in controls) {
      $(k).value = controls[k]
      $('out-' + k).textContent = controls[k] + (sliders[k][4] ?? '%')
    }
    seeds.set(active, seed)
    $('seed').value = seed
    $('status').textContent = 'Generating preview…'
    for (const k of ['png', 'zip', 'all', 'set']) $(k).disabled = true
    timer = setTimeout(async () => {
      try {
        const result = await render(active, 512, seed)
        if (rev !== revision) return
        preview = result
        for (const b of buttons)
          b.firstChild.getContext('2d').drawImage(bitmap(result[b.dataset.map], 512), 0, 0, 90, 90)
        replan()
        if (arranged) world.paint(preview, active, controls, seed, useWorld)
        else paint()
        $('status').textContent = world ? '512 px preview' : 'WebGL 2 is required for lighting and 3D.'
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
    const entries =
      mode === 'all'
        ? recipes
        : mode === 'set'
          ? [active, ...[1, 2].map((i) => ({ ...active, seed: (seed + i) >>> 0, edgeSeed: seed }))]
          : [active]
    const files = {},
      manifest = {
        version: 1,
        groundSampling: useWorld ? 'world' : 'grid',
        worldSampler: 2,
        size: n,
        controls,
        channels,
        albedo: channelInfo.albedo.space,
        data: channelInfo.normal.space,
        normal: 'tangent +Y',
        tiles: [],
      }
    try {
      for (const [index, recipe] of entries.entries()) {
        const tileSeed = seeds.get(recipe) ?? recipe.seed ?? initialSeed
        if (plan && recipe.geology) recipe.layout = plan(recipe, tileSeed)
        const name = recipe.kind + '-' + tileSeed
        $('status').textContent = 'Preparing ' + (index + 1) + ' of ' + entries.length + '…'
        const data = n === 512 && recipe === active ? preview : await render(recipe, n, tileSeed)
        if (rev !== revision) return
        const dir = entries.length > 1 ? String(index + 1) + '-' + name + '/' : ''
        manifest.tiles.push({
          dir,
          recipe,
          seed: tileSeed,
          tileMeters: recipe.tileMeters,
          displacementPerTile: displacementPerTile(recipe, controls.relief),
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
  for (const k of ['png', 'zip', 'all', 'set']) $(k).onclick = () => download(k)
  for (const b of buttons) b.onclick = () => select(b.dataset.map)
  $('arrange').onclick = () => {
    const next = !arranged
    if (next) viewMode(true)
    else select(null)
  }
  $('lit').onclick = () => select(null)
  $('world').onclick = () => {
    useWorld = !useWorld
    $('world').ariaPressed = String(useWorld)
    $('world').textContent = useWorld ? 'World blend' : 'Tile grid'
    // Comparison only. Keep camera and specimen transforms fixed.
    if (preview) world.paint(preview, active, controls, seed, useWorld)
  }
  $('repeat').onclick = () => {
    repeat = !repeat
    $('repeat').ariaPressed = String(repeat)
    paint()
  }
  $('close').onclick = () => dialog.close()
  dialog.onclose = () => {
    if (dialog.open) return
    revision++
    if (home) home.append(...$('settings').children)
    home = null
    world?.clear()
    started = false
    stop()
    preview = null
  }
  function replaceRecipe(next) {
    const i = recipes.indexOf(active)
    original.set(next, original.get(active))
    original.delete(active)
    active = recipes[i] = next
    $('kind').options[i].textContent = next.label
  }
  $('blend').onclick = () => $('file').click()
  $('file').onchange = async () => {
    const file = $('file').files[0]
    if (!file) return
    const rev = revision
    $('file').value = ''
    try {
      if (file.size > 2000000) throw Error('Choose a recipe smaller than 2 MB.')
      const manifest = JSON.parse(await file.text())
      if (revision !== rev) return
      const next = blendGround(active, manifest)
      if (active.geology) {
        next.geology = active.geology
        layoutKey = null
      }
      replaceRecipe(next)
      mixture()
      update()
    } catch (err) {
      $('status').textContent = err.message
    }
  }
  $('reset').onclick = () => {
    replaceRecipe(structuredClone(original.get(active)))
    mixture()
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
    mixture()
    if (arranged && $('arrange').hidden) select(null)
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
    if (world && !busy) {
      view.setPointerCapture(e.pointerId)
      move(e)
    }
  }
  view.onpointermove = (e) => {
    if (!busy && view.hasPointerCapture(e.pointerId)) move(e)
  }
  // The study can lend the preview its arrangement controls. Keeping the
  // same DOM nodes gives both inspectors a single source of settings.
  let home
  return (list, inputSeed, makeScene, settings, makePlan) => {
    plan = makePlan
    if (!dialog.open) {
      useWorld = true
      $('world').ariaPressed = 'true'
      $('world').textContent = 'World blend'
    }
    layoutKey =
      makePlan && list[0].layout
        ? JSON.stringify([inputSeed, list[0].patches, list[0].mix.map((c) => c.weight)])
        : null
    if (settings && !home) {
      home = settings.parentNode
      $('settings').append(settings)
    }
    if (dialog.open) {
      started = false
      preview = null
    }
    // A device without WebGL 2 can still inspect, bake and export raw maps.
    world ??= studio($('scene'))
    $('lit').hidden = !world
    create = world && makeScene
    viewMode(false)
    recipes = structuredClone(list)
    original = new Map(recipes.map((r, i) => [r, list[i]]))
    initialSeed = inputSeed
    seeds = new Map()
    lock(false)
    $('kind').replaceChildren(...list.map((r, i) => new Option(r.label, i)))
    $('all').hidden = list.length === 1
    $('all').textContent = 'Collection · ' + list.length + ' materials ↓'
    active = recipes[0]
    mixture()
    seed = active.seed ?? inputSeed
    controls = { ...defaults }
    light = [-0.6, 0.62]
    repeat = false
    $('repeat').ariaPressed = 'false'
    for (const c of dialog.querySelectorAll('canvas:not(#p-scene)'))
      c.getContext('2d').clearRect(0, 0, c.width, c.height)
    select(world ? null : 'albedo')
    if (!dialog.open) {
      dialog.showModal()
      dialog.scrollTop = $('tools').scrollTop = 0
    }
    if (
      create &&
      active.kind === 'ground' &&
      (settings || document.querySelector('#modal[open],#viewer[open]'))
    )
      viewMode(true)
    update()
    // Placement controls can change the scene without discarding an
    // edited material, its seed or the current wavelet settings.
    return () => {
      layoutKey = null
      replan()
      if (preview && arranged) world.paint(preview, active, controls, seed, useWorld)
    }
  }
}
