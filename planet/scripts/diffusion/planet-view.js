import { exposedLand, groundColor, shelfColor } from '../../src/terrain-color.js'
document.querySelector('h1').textContent = meta.world
const byId = (id) => document.getElementById(id)
const globes = [...document.querySelectorAll('canvas')]
const width = meta.width,
  height = width / 2,
  n = width * height
const clamp = (x) => Math.max(0, Math.min(1, x))
const degree = Math.PI / 180
const plates = !!meta.routes
const home = plates ? [14, 1] : [38, 19]
let [lon, lat] = home
let mode = plates && location.hash === '#rivers' ? 'rivers' : 'both',
  clouds = !plates,
  frost = !plates,
  sites = false
let heights, dry, ice, cover, legacy, units, motion, sediment, lakes
const modes = ['both', 'compare', 'raw']
if (plates) {
  modes.push('baseline', 'process', 'rivers')
  byId('rivers').hidden = false
  byId('baseline').hidden = byId('process').hidden = false
}

// Colour and exaggerated hillshade use a common scale in both comparisons.
// Light for the local relief comes from the northwest in body coordinates.
const maps = []
const links = [...byId('legend').querySelectorAll('a')]
links.forEach((link, i) => {
  link.href = meta.sites[i].href
})
const pins = globes.map((canvas) =>
  links.map((link, i) => {
    const pin = link.cloneNode()
    pin.className = 'pin'
    pin.title = link.textContent
    pin.textContent = i + 1
    pin.hidden = true
    canvas.parentElement.append(pin)
    return pin
  }),
)
function texture(layer) {
  if (maps[layer]) return maps[layer]
  const rgb = new Uint8ClampedArray(n * 4)
  const offset = layer < 3 ? layer * n : 0
  const grid = layer === 3 ? legacy : heights
  for (let j = 0; j < height; j++) {
    const start = j * width
    const y = Math.cos((Math.PI * (j + 0.5)) / height)
    const eastScale = Math.max(0.15, Math.sin((Math.PI * (j + 0.5)) / height))
    for (let i = 0; i < width; i++) {
      const k = start + i,
        p = k * 4
      const east = k + (i === width - 1 ? 1 - width : 1),
        west = k + (i === 0 ? width - 1 : -1)
      const north = j ? k - width : k,
        south = j === height - 1 ? k : k + width
      const h = grid[offset + k]
      const dx = (grid[offset + east] - grid[offset + west]) / eastScale
      const dy = grid[offset + south] - grid[offset + north]
      const relief = (dx + 0.8 * dy) / Math.sqrt((plates ? 570 : 1700) ** 2 + dx * dx + dy * dy)
      const frozen = layer >= 2 || !frost ? 0 : ice[k] / 255
      let r, g, b
      if (h < 0) {
        const shallow = Math.exp(h / 310)
        r = 5 + 12 * shallow
        g = 31 + 86 * shallow
        b = 63 + 70 * shallow
        rgb[p + 3] = 255 * (1 - frozen)
      } else {
        const arid = layer >= 2 ? 0.55 : dry[k] / 255
        const upland = clamp((h - 450) / 2750)
        r = 42 + 144 * arid + upland * 38
        g = 82 + 58 * arid + upland * 34
        b = 57 + 36 * arid + upland * 66
      }
      if (plates) {
        // The paired geographic maps share an elevation ramp. The main
        // globe also uses moisture and seasonal cover on the new coast.
        if (h > 0) {
          const arid = layer < 2 ? dry[k] / 255 : 0.38
          ;[r, g, b] = groundColor(h, arid)
        } else {
          const shelf = shelfColor(h)
          r = 5 + 21 * shelf
          g = 29 + 89 * shelf
          b = 62 + 76 * shelf
        }
        if (layer === 5) {
          const angle = units[k] * 2.4
          const stress = (motion[k] - 128) / 127
          const gain = clamp(2.15 * Math.abs(stress))
          const light = h > 0 ? 1 : 0.55
          r = light * (108 + 38 * Math.sin(angle)) * (1 - gain) + (stress > 0 ? 255 : 73) * gain
          g = light * (131 + 32 * Math.cos(angle)) * (1 - gain) + (stress > 0 ? 137 : 222) * gain
          b = light * (142 + 26 * Math.sin(angle + 2)) * (1 - gain) + (stress > 0 ? 62 : 255) * gain
        }
        if (layer === 6) {
          const delta = (sediment[k] - 128) / 127
          const gain = clamp(1.5 * Math.abs(delta))
          r = r * 0.68 * (1 - gain) + (delta > 0 ? 255 : 163) * gain
          g = g * 0.68 * (1 - gain) + (delta > 0 ? 195 : 86) * gain
          b = b * 0.77 * (1 - gain) + (delta > 0 ? 80 : 70) * gain
        }
      }
      if (layer < 2 && h > 0) [r, g, b] = exposedLand([r, g, b], meta.equator, y, h)
      if ((layer === 6 || layer === 7) && lakes[k]) {
        if (lakes[k] === 1) {
          r = 222
          g = 190
          b = 136
        } else {
          const shallow = 1 - lakes[k] / 255
          r = 9 + 24 * shallow
          g = 65 + 94 * shallow
          b = 106 + 67 * shallow
          rgb[p + 3] = 0
        }
      }
      const shade = 1 + (h > 0 ? 0.53 : plates ? 0.21 : 0.08) * relief
      rgb[p] = (r + (222 - r) * frozen) * shade
      rgb[p + 1] = (g + (235 - g) * frozen) * shade
      rgb[p + 2] = (b + (246 - b) * frozen) * shade
    }
  }
  return (maps[layer] = rgb)
}
function draw(canvas, angle, tilt, layer, quick) {
  const ctx = canvas.getContext('2d')
  const size = quick ? 340 : Math.min(1700, Math.round(canvas.clientWidth * 2))
  canvas.width = canvas.height = size
  const pixels = ctx.createImageData(size, size),
    rgba = pixels.data
  const map = texture(layer)
  const c = Math.cos(angle * degree),
    s = Math.sin(angle * degree),
    ct = Math.cos(tilt * degree),
    st = Math.sin(tilt * degree)
  const radius = size * 0.461
  const air = layer !== 2 && layer !== 5 && layer !== 6
  const weather = air && layer < 2 && clouds
  for (let j = 0; j < size; j++) {
    const v = (size * 0.5 - j - 0.5) / radius
    for (let i = 0; i < size; i++) {
      const u = (i + 0.5 - size * 0.5) / radius,
        r = u * u + v * v,
        k = (j * size + i) * 4
      const light = -0.49 * u + 0.28 * v
      if (r > 1) {
        if (air && r < 1.15) {
          rgba[k] = 88
          rgba[k + 1] = 165
          rgba[k + 2] = 249
          rgba[k + 3] = (74 + 116 * light) * Math.exp(-40 * (r - 1))
        }
        continue
      }
      const d = Math.sqrt(1 - r)
      const f = ct * d - st * v,
        y = ct * v + st * d
      const x = c * u + s * f,
        z = c * f - s * u
      const col = Math.min(width - 1, Math.floor(width * (0.5 + Math.atan2(x, z) / (2 * Math.PI))))
      const row = Math.min(height - 1, Math.floor(height * (0.5 - Math.asin(y) / Math.PI)))
      const q = row * width + col,
        p = q * 4
      const sun = clamp(light + 0.826 * d)
      const limb = air ? (1 - d) ** 3 * (0.48 + sun) : 0
      const glint = map[p + 3] * 0.32 * clamp(-0.257 * u + 0.147 * v + 0.955 * d) ** 94
      const cloud = weather ? cover[q] / 255 : 0
      const shadow = weather ? cover[Math.max(0, row - 2) * width + ((col + width - 2) % width)] / 255 : 0
      const brightness = (0.105 + 0.99 * sun ** 0.69) * (1 - 0.4 * shadow) * (1 - cloud)
      const white = cloud * (0.22 + 0.85 * sun ** 0.62) * (1 + 0.26 * (cloud - shadow))
      rgba[k] = (map[p] + glint) * brightness + 243 * white + 75 * limb
      rgba[k + 1] = (map[p + 1] + glint) * brightness + 248 * white + 136 * limb
      rgba[k + 2] = (map[p + 2] + glint) * brightness + 255 * white + 211 * limb + 8 * sun
      rgba[k + 3] = 255
    }
  }
  ctx.putImageData(pixels, 0, 0)
  if (layer === 6 || layer === 7) {
    ctx.lineCap = 'round'
    const scale = radius / 1e5
    function project(x, y, z) {
      const f = x * s + z * c
      return [size / 2 + scale * (c * x - s * z), size / 2 - scale * (ct * y - st * f)]
    }
    for (let band = 0; band < 4; band++) {
      ctx.beginPath()
      for (const a of meta.routes) {
        if (a[12] !== band) continue
        const near = ct * (a[0] * s + a[2] * c) + a[1] * st
        const far = ct * (a[9] * s + a[11] * c) + a[10] * st
        if (near < 0 || far < 0) continue
        ctx.moveTo(...project(a[0], a[1], a[2]))
        ctx.bezierCurveTo(
          ...project(a[3], a[4], a[5]),
          ...project(a[6], a[7], a[8]),
          ...project(a[9], a[10], a[11]),
        )
      }
      ctx.lineWidth = size * (0.00084 + 0.00048 * band)
      ctx.strokeStyle = layer === 6 ? '#81e0fb' : '#67dff4'
      ctx.stroke()
    }
  }
  meta.sites.forEach(({ up: [x, y, z] }, i) => {
    const pin = pins[globes.indexOf(canvas)][i]
    const f = x * s + z * c
    pin.hidden = !sites || ct * f + st * y < 0
    if (pin.hidden) return
    pin.style.left = 50 + 46.1 * (x * c - z * s) + '%'
    pin.style.top = canvas.clientWidth * (0.5 - 0.461 * (ct * y - st * f)) + 'px'
  })
  const caption = canvas.nextElementSibling
  caption.firstElementChild.textContent = [
    plates ? 'Plates + erosion' : 'Original Planet Assembly',
    plates ? 'Plates + erosion + diffusion' : 'Coarse + procedural',
    'Coarse elevation',
    'Orbis',
    'Plates + erosion',
    'Plate motion',
    'Erosion and deposition',
    'Rivers and inland basins',
  ][layer]
  const degrees = (value, directions) => Math.abs(Math.round(value)) + '°' + directions[Number(value >= 0)]
  caption.lastElementChild.textContent =
    degrees(tilt, 'SN') + '  ' + degrees((((angle % 360) + 540) % 360) - 180, 'WE')
}
function render(quick = false) {
  if (!heights) return
  const pair = {
    both: [1, 1],
    raw: [2, 2],
    compare: [0, 1],
    baseline: [3, 4],
    process: [5, 6],
    rivers: [7, 7],
  }[mode]
  const opposite = pair[0] === pair[1]
  draw(globes[0], lon, lat, pair[0], quick)
  draw(globes[1], opposite ? lon + 180 : lon, opposite ? -lat : lat, pair[1], quick)
}
function update() {
  for (const id of modes) byId(id).setAttribute('aria-pressed', mode === id)
  const enabled = mode === 'both' || mode === 'compare'
  byId('ice').disabled = byId('clouds').disabled = !enabled
  byId('ice').setAttribute('aria-pressed', frost && enabled)
  byId('clouds').setAttribute('aria-pressed', clouds && enabled)
  byId('sites').setAttribute('aria-pressed', sites)
  byId('legend').hidden = !sites
  byId('detail').textContent =
    mode === 'rivers'
      ? 'Blue channels · Teal inland water · Sand exposed beds · Catchments ≥ 40,000 km²'
      : mode === 'baseline'
        ? 'Same seed, target water area and colours · Climate hidden'
        : mode === 'process'
          ? 'Orange collision · Cyan rift | Rust erosion · Gold deposition · Blue catchments ≥ 40,000 km²'
          : mode === 'raw'
            ? 'Model waterline · ~' + Math.round(meta.radius * Math.PI / 224) + ' km cells at face centres · No climate layers'
            : (plates ? 'Plate coastline · Six faces · ' : 'Orbis coastline · Six faces · ') +
              (clouds ? 'Atmos at tick ' + meta.tick : 'Clouds hidden')
  render()
}
for (const id of modes)
  byId(id).onclick = () => {
    mode = id
    update()
  }
byId('clouds').onclick = () => {
  clouds = !clouds
  update()
}
byId('ice').onclick = () => {
  frost = !frost
  maps.length = 0
  update()
}
byId('sites').onclick = () => {
  sites = !sites
  update()
}
byId('reset').onclick = () => {
  ;[lon, lat] = home
  render()
}
for (const canvas of globes) {
  let drag
  const sign = () => (canvas === globes[1] && (mode === 'both' || mode === 'raw') ? -1 : 1)
  const clampLat = (t) => Math.max(-90, Math.min(90, t))
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    drag = { x: e.clientX, y: e.clientY, lon, lat }
  }
  canvas.onpointermove = (e) => {
    if (!drag) return
    const scale = 150 / canvas.clientWidth
    lon = drag.lon - (e.clientX - drag.x) * scale
    lat = clampLat(drag.lat + (e.clientY - drag.y) * scale * sign())
    render(true)
  }
  canvas.onlostpointercapture = () => {
    drag = null
    render()
  }
  canvas.onkeydown = (e) => {
    if (!e.key.startsWith('Arrow')) return
    e.preventDefault()
    lon += e.key === 'ArrowRight' ? 10 : e.key === 'ArrowLeft' ? -10 : 0
    lat = clampLat(lat + sign() * (e.key === 'ArrowUp' ? 10 : e.key === 'ArrowDown' ? -10 : 0))
    render()
  }
}
async function start() {
  const binary = atob(packed)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i)
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'))
  const buffer = await new Response(stream).arrayBuffer()
  heights = new Int16Array(buffer, 0, n * 3)
  dry = new Uint8Array(buffer, n * 6, n)
  ice = new Uint8Array(buffer, n * 7, n)
  cover = new Uint8Array(buffer, n * 8, n)
  if (plates) {
    legacy = new Int16Array(buffer, n * 9, n)
    units = new Uint8Array(buffer, n * 11, n)
    motion = new Uint8Array(buffer, n * 12, n)
    sediment = new Uint8Array(buffer, n * 13, n)
    lakes = new Uint8Array(buffer, n * 14, n)
  }
  byId('info').textContent =
    'Planet Assembly  /  Seed ' + meta.seed + '  /  ' + (meta.radius * 2).toLocaleString('en-US') + ' km diameter'
  update()
  window.onresize = () => render()
}
start()
