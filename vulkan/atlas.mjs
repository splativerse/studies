import { initial as encounter } from '../cosmos/src/encounter.js'
import { generate as nebula, catalog as nebulae } from '../nebulae/src/model.js'
import { frame as galaxy } from '../cosmos/src/passage.js'
import { catalog as cosmos } from '../cosmos/src/model.js'
import { stars } from '../astra/src/model.js'
import { activity } from '../astra/src/activity.js'
import { starField } from '../astra/src/field.js'
import { defaults, experiments, evolve, surface } from '../orbis/src/model.js'
import { planetField } from '../orbis/src/field.js'
import { disk } from '../orbis/src/rings.js'
import { backdrop, softwareRenderer } from '../atlas/software.js'
import { settings } from '../atlas/body-view.js'
import { validateKernels } from '../atlas/kernel-ui.js'
import { compose } from '../atlas/coupling.js'
import { bake, stencils, pieces } from '../atlas/bezier.js'

// The study's software renderer only needs pixel storage. Its dark
// nebula view allocates a second canvas for the fixed emitting background.
function canvas() {
  let image
  const ctx = {
    createImageData: (width, height) => ({ width, height, data: new Uint8ClampedArray(4 * width * height) }),
    putImageData: (im) => {
      image = im
    },
    getImageData: () => image,
  }
  return { getContext: () => ctx }
}
function emittingSheet(field) {
  if (globalThis.document) return backdrop(field)
  globalThis.document = { createElement: canvas }
  try {
    return backdrop(field)
  } finally {
    delete globalThis.document
  }
}

export const catalogs = {
  nebulae: Object.values(nebulae).map((x) => x[0]),
  cosmos: Object.values(cosmos).map((x) => x[0]),
  orbis: Object.keys(experiments),
  astra: stars.map((x) => x[0]),
}
export function params(name, preset) {
  const p = { ...settings(), power: 1, opacity: 1, slice: 2, count: 4000 }
  if (name === 'astra') return { ...p, ...activity(stars.find((a) => a[0] === preset)), spots: 0.18, nm: 0 }
  if (name === 'orbis')
    return {
      ...p,
      ...defaults,
      ...experiments[preset][2],
      age: 100,
      weak: false,
      density: 4,
      grain: 1.3,
      amount: 0.00001,
      bound: 70,
      time: 0,
      life: 100,
    }
  const catalog = name === 'cosmos' ? cosmos : nebulae
  const id = Object.keys(catalog).find((k) => catalog[k][0] === preset)
  return {
    ...p,
    spread: 1,
    structure: 1,
    detail: 0.28,
    pitch: catalog[id][3],
    ...(id === 'pair' ? encounter : {}),
    ...(id === 'dark' ? { dark: true, backlight: 1 } : {}),
    ...(name === 'cosmos'
      ? { arms: id === 'flocculent' ? 6 : 2, bulge: 1, formation: 1, warp: 0.35, dust: 1 }
      : {}),
  }
}

export function atlas(name, preset, p, w, engine = false) {
  if (
    !Number.isInteger(p.count) ||
    p.count < 128 ||
    p.count > 64000 ||
    p.zoom <= 0 ||
    p.zoom > 6 ||
    !['bezier', 'classic', 'point'].includes(p.kernel) ||
    p.mix < 0 ||
    p.mix > 1 ||
    Math.abs(p.gradient) > 1 ||
    p.power < 0 ||
    p.opacity < 0 ||
    p.exposure <= 0 ||
    (p.dust ?? 1) < 0
  )
    throw Error('Invalid field controls')
  let scale,
    scene,
    radius = 0
  const point = p.kernel === 'point'
  if (point) p = { ...p, kernel: 'classic' }
  validateKernels(p)
  if (
    p.structure < 0.35 ||
    p.structure > 2 ||
    p.spread < 0.3 ||
    p.spread > 1.8 ||
    p.detail < 0 ||
    p.detail > 1
  )
    throw Error('Invalid field shape')
  if (name === 'astra') {
    const star = stars.find((a) => a[0] === preset)
    const s = starField({ star, seed: p.seed, q: p, spots: p.spots, nm: p.nm }, p)
    scene = s.field
    radius = s.radius
  } else if (name === 'orbis') {
    const body = evolve(p, p.age)
    const item = { p, body, shell: surface(p, body, p.weak) }
    const s = planetField(
      { item, seed: p.seed, disk: { grain: p.grain, result: disk({ ...p, source: 'impact' }) } },
      p,
    )
    scene = s.field
    radius = s.radius
  } else {
    const catalog = name === 'cosmos' ? cosmos : nebulae
    const id = Object.keys(catalog).find((k) => catalog[k][0] === preset)
    scale = { nominalDiameter: catalog[id][1], unit: catalog[id][2] }
    scene = (name === 'cosmos' ? galaxy : nebula)({ ...p, id })
  }
  // Point diagnostic preserves the trace and integrated weight.
  if (point)
    for (let j = 3; j < scene.rows.length; j += 22) {
      const a = scene.rows,
        v = (a[j] + a[j + 3] + a[j + 5]) / 3
      a.set([v, 0, 0, v, 0, v], j)
    }
  if (p.kernel === 'classic') scene = { ...scene, sweeps: undefined, links: undefined }
  const field = compose(scene),
    ref = bake(field),
    n = field.rows.length / 22
  let pixels, bg
  if (!engine) {
    const view = { ...p, mode: 0, bodyRadius: p.opaque ? radius : 0 }
    // Use the actual study's JS reference rasterizer without a browser.
    const target = canvas()
    bg = p.dark ? emittingSheet(ref) : null
    softwareRenderer(target, w)(ref, view, w)
    pixels = target.getContext().getImageData().data
  }
  const end = 234 + n * 36
  const data = new Float32Array(end + (engine ? n + 1 : 0) + (bg ? 2 + 3 * bg.width ** 2 : 0))
  if (bg) {
    data.set([bg.width, p.backlight], end)
    for (let i = 0; i < bg.width ** 2; i++)
      for (let c = 0; c < 3; c++) data[end + 2 + i * 3 + c] = bg.data[i * 4 + c] / 255
  }
  data.set([
    w,
    p.yaw,
    p.pitch,
    p.exposure,
    p.power,
    p.opacity,
    p.slice,
    ref.populations ? p.dust : -1,
    p.opaque ? radius : 0,
    field.lights.length,
    n,
    p.zoom,
  ])
  field.lights.forEach(({ color }, i) => data.set(color, 12 + i * 3))
  data.set(
    stencils.flat().flatMap((s) => [...s.center, ...s.axis, s.weight, s.u]),
    24,
  )
  let curves = 0
  for (let i = 0; i < n; i++) {
    const k = 234 + 36 * i
    data.set(field.rows.subarray(i * 22, i * 22 + 22), k)
    if (!field.sweeps?.[13 * i]) continue
    curves++
    data.set(field.sweeps.subarray(i * 13, 13 * i + 13), k + 22)
    data[k + 35] = field.links?.[4 * i + 1] ?? 0
  }
  if (engine) {
    // Host-selected subdivision fixes stable offsets even at a floating point threshold.
    for (let i = 0; i < n; i++)
      data[end + i + 1] = data[end + i] + (field.sweeps ? pieces(field.sweeps, i * 13) : 1)
    if (data[end + n] * 22 !== ref.rows.length) throw Error('Inconsistent curve offsets')
    return {
      kernel: 'field',
      data,
      values: ref.rows,
      passes: [n],
      scratch: 1,
      stats: { curves, sources: n, lights: field.lights, scale: scale ?? { bodyRadiusInSceneUnits: radius } },
    }
  }
  const mass = (rows) => {
    let sum = 0
    for (let j = 9; j < rows.length; j += 22) sum += rows[j]
    return sum
  }
  const weight = mass(scene.rows),
    bakedWeight = mass(ref.rows)
  if (Math.abs(bakedWeight - weight) > 1e-5 * Math.max(1, weight))
    throw Error('Curve expansion changed total weight')
  return {
    kernel: 'atlas',
    data,
    passes: [n, w * w],
    scratch: 4 * w * w,
    stats: { curves, splats: n - curves, weight, bakedWeight },
    values: Float32Array.from({ length: w * w * 3 }, (_, i) => pixels[Math.floor(i / 3) * 4 + (i % 3)] / 255),
  }
}
