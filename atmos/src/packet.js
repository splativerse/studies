import { layerInfo } from './decks.js'
import { fallout } from './fallout.js'
import { bulk } from './bulk.js'
import { zipSync, zlibSync } from 'three/addons/libs/fflate.module.js'
import { inventory } from './rain.js'
import { reconstruct } from './gaussian.js'
import { camera, render, light, error, transmissionError } from './render.js'

const utf8 = (s) => new TextEncoder().encode(s)
const json = (o) => utf8(JSON.stringify(o, null, 2))
const bytes = (a) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength)
const join = (...arrays) => {
  const result = new Uint8Array(arrays.reduce((n, a) => n + a.length, 0))
  let i = 0
  for (const a of arrays) {
    result.set(a, i)
    i += a.length
  }
  return result
}
const u32 = (x) => Uint8Array.of(x >>> 24, x >>> 16, x >>> 8, x)
function chunk(tag, data) {
  const buf = join(utf8(tag), data)
  let c = -1
  for (const b of buf) {
    c ^= b
    for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (-(c & 1) & 0xedb88320)
  }
  return join(u32(data.length), buf, u32(~c))
}
// The browser and the CLI use the same lossless encoder. Canvas readback
// would quantize colors through premultiplied alpha at translucent edges.
export function png(rgba, n) {
  const stride = n * 4,
    scan = new Uint8Array(n * (stride + 1))
  for (let i = 0; i < n; i++) scan.set(rgba.subarray(i * stride, (i + 1) * stride), i * (stride + 1) + 1)
  return join(
    Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10),
    chunk('IHDR', join(u32(n), u32(n), Uint8Array.of(8, 6, 0, 0, 0))),
    chunk('IDAT', zlibSync(scan, { level: 4 })),
    chunk('IEND', new Uint8Array()),
  )
}
export const sampleRecipe = (v, f) => ({
  tool: 'Atmos',
  version: 1,
  seed: v.seed,
  params: v.params,
  block: f.block,
  resolution: v.n,
})
export const split = (seed) =>
  seed === 1729 ? 'holdout' : [101, 509].includes(seed) ? 'validation' : 'train'
export function layout(v, f) {
  return {
    ...sampleRecipe(v, f),
    split: split(v.seed),
    form: v.form,
    layer: layerInfo(v.params),
    grid: { origin: v.origin, step: v.step, extent: v.extent },
    space:
      'Right-handed, Y up, metres. Minimum corner origin. Voxel centers offset by half a step. X fastest, then Y, Z.',
    binary:
      f.block < 0
        ? 'Little endian. extinction.f32 stores inverse metres. Free centers have no block index.'
        : 'Little endian. extinction.f32 stores inverse metres. blocks.u16 stores the minimum xyz voxel index of each occupied block in row order.',
    count: f.count,
    gaussians:
      'gaussians.f32 rows [x,y,z,Cxx,Cxy,Cxz,Cyy,Cyz,Czz,mass]. Covariance in m^2. Mass in m^2 multiplies a unit-integral normal to give extinction in 1/m.',
  }
}
export async function packet(v, f, progress = () => {}, size = 256) {
  const { profile, ...diagnostics } = v.state
  const csv = [
    'z_m,p_Pa,parcel_K,ambient_K,buoyancy_m_s2,vapor_kg_kg,' +
      (v.params.deck ? 'proxy_condensate_kg_m3' : 'proxy_water_kg_m3'),
    ...profile.map((a) => [a.z, a.p, a.T, a.ambient, a.buoyancy, a.vapor, a.water].join(',')),
  ]
  const files = {
    'recipe.json': json(sampleRecipe(v, f)),
    'precipitation.json': json(fallout(v).event),
    'profile.csv': utf8(csv.join('\n') + '\n'),
    'extinction.f32': bytes(v.sigma),
    ...(f.cells ? { 'blocks.u16': bytes(f.cells) } : {}),
    'gaussians.f32': bytes(f.rows),
  }
  if (f.sizes) files['sizes.u16'] = bytes(f.sizes)
  const proxy = reconstruct(v, f),
    a = light(v),
    b = light(proxy),
    frames = []
  for (let i = 0; i < 12; i++) {
    await progress(i, 12)
    const cam = camera(v, (i * Math.PI) / 6, [0.08, 0.35, -0.22][i % 3])
    const ref = render(v, a, cam, size),
      approx = render(proxy, b, cam, size)
    const name = String(i).padStart(2, '0') + '.png'
    const file_path = 'reference/' + name,
      comparison = 'gaussian/' + name
    frames.push({
      file_path,
      comparison,
      transform_matrix: cam.matrix,
      camera_angle_x: cam.fov,
      alpha_mae: error(ref, approx),
    })
    files[file_path] = png(ref, size)
    files[comparison] = png(approx, size)
  }
  files['manifest.json'] = json({
    ...layout(v, f),
    diagnostics,
    atmosphere: bulk(v.params),
    inventory: { reference: inventory(v), reconstructed: inventory(proxy) },
    fit:
      f.block < 0
        ? 'Free 3D Gaussian mixture with overlapping responsibilities'
        : f.sizes
          ? 'Adaptive. Block 0 uses sizes.u16 xyz dimensions per block with blocks.u16 minimum indices.'
          : 'Uniform',
    transmission_mae: transmissionError(v, a, b),
    images:
      'Straight-alpha sRGB PNG. Centered pinhole, square pixels. OpenGL camera-to-world rows, local -Z forward, +Y up, angles in radians. Light from (-cos(sun), sin(sun), 0) with sun in degrees. Gaussian mixture resampled on grid before rendering.',
    width: size,
    height: size,
    frames,
  })
  return zipSync(files, { level: 4, mtime: new Date(2000, 0, 1) })
}
