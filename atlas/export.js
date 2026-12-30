import { schema, stride, types, illuminate, tau } from './field.js'
export function packet(field, settings, entry, study) {
  const [name, width, unit] = entry
  return {
    format: 'gaussian-field',
    version: 1,
    study,
    name,
    settings,
    coordinates: { frame: 'right-handed, Y up', lengthUnit: unit, unitsPerCoordinate: width / 2 },
    background: field.background
      ? {
          frame: 'camera-facing, behind foreground',
          widthInForegroundDiameters: 3,
          rows: Array.from({ length: field.background.rows.length / stride }, (_, i) =>
            Array.from(field.background.rows.subarray(i * stride, (i + 1) * stride)),
          ),
        }
      : undefined,
    bezier: field.sweeps
      ? {
          version: 1,
          density: '6t(1-t) dt on [0,1] convolved with isotropic Gaussian of standard deviation sigma',
          schema: [
            'row',
            'sigma',
            'x0',
            'y0',
            'z0',
            'x1',
            'y1',
            'z1',
            'x2',
            'y2',
            'z2',
            'x3',
            'y3',
            'z3',
            'curveFraction',
            'gradient',
            'attachment',
            'knotT',
          ],
          attachments: ['independent', 'sheath', 'knot'],
          curves: curveRecords(field.sweeps, field.links),
        }
      : undefined,
    morphology: field.morphology,
    passage: field.passage,
    motion: field.motion,
    populations: field.populations,
    nativeShapes: field.nativeShapes ? Array.from(field.nativeShapes) : undefined,
    schema,
    types,
    semantics: {
      weight: 'Integrated relative weight in squared scene coordinates',
      rgb: 'Unlit linear response',
      flux: 'Softened incident power before attenuation and global power multiplier',
      tau: 'Unit-opacity integrated extinction to each emitter',
      radius: 'Plummer softening length in scene coordinates',
    },
    lights: field.lights,
    shadowGaussians: field.shadows,
    rows: Array.from({ length: field.rows.length / stride }, (_, i) =>
      Array.from(field.rows.subarray(i * stride, (i + 1) * stride)),
    ),
  }
}
// Every generator produces an axisymmetric covariance C=vI+k uuᵀ, k>=0.
// Extract its axis from the longest column of C-vI. Orient local X along u.
export function factors(r, j) {
  const [xx, xy, xz, yy, yz, zz] = r.subarray(j + 3, j + 9)
  const k = Math.sqrt(
    ((xx - yy) ** 2 + (xx - zz) ** 2 + (yy - zz) ** 2) / 2 + 3 * (xy * xy + xz * xz + yz * yz),
  )
  const v = (xx + yy + zz - k) / 3
  const d = Math.max(xx, yy, zz)
  const axis = d === xx ? [xx - v, xy, xz] : d === yy ? [xy, yy - v, yz] : [xz, yz, zz - v]
  const n = Math.hypot(...axis)
  const [x, y, z] = n > 1e-12 ? axis.map((a) => a / n) : [1, 0, 0]
  const quat = [1 + x, 0, -z, y],
    q = Math.hypot(...quat)
  return { v, k, axis: [x, y, z], rotation: q > 1e-8 ? quat.map((a) => a / q) : [0, 0, 1, 0] }
}
export function ply(field, p) {
  const properties =
    'x y z nx ny nz f_dc_0 f_dc_1 f_dc_2 opacity scale_0 scale_1 scale_2 rot_0 rot_1 rot_2 rot_3'.split(' ')
  const a = field.rows,
    N = a.length / stride
  const header = [
    'ply',
    'format binary_little_endian 1.0',
    'element vertex ' + N,
    ...properties.map((k) => 'property float ' + k),
    'end_header',
    '',
  ].join('\n')
  const bytes = new Uint8Array(header.length + N * 68)
  bytes.set(new TextEncoder().encode(header))
  const data = new DataView(bytes.buffer)
  let at = header.length
  function write(v) {
    data.setFloat32(at, v, true)
    at += 4
  }
  for (let j = 0; j < a.length; j += stride) {
    const { v, k, rotation } = factors(a, j)
    const strength = (a[j + 9] * p.exposure) / (tau * Math.sqrt((v + k) * v))
    const alpha =
      a[j + 13] === 2 && (!p.power || (p.solo && p.solo !== Math.floor(j / (stride * 3)) + 1))
        ? 1e-6
        : Math.min(0.99999, Math.max(1e-6, -Math.expm1(-strength)))
    const dc = (a[j + 13] === 3 ? [0.04, 0.026, 0.022] : illuminate(field, j, p)).map(
      (x) => (Math.min(1, Math.max(0, x)) - 0.5) / 0.28209479177387814,
    )
    const w = Math.log(v) * 0.5
    ;[
      a[j],
      a[j + 1],
      a[j + 2],
      0,
      0,
      0,
      ...dc,
      Math.log(alpha / (1 - alpha)),
      0.5 * Math.log(v + k),
      w,
      w,
      ...rotation,
    ].forEach(write)
  }
  return bytes
}

function curveRecords(data, links) {
  const result = []
  for (let i = 0; i < data.length; i += 13)
    if (data[i])
      result.push([
        i / 13,
        ...data.subarray(i, i + 13),
        ...(links ? links.subarray((i / 13) * 4, (i / 13) * 4 + 4) : [1, 0, 0, 0.5]),
      ])
  return result
}
