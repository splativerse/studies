import { matSurface } from './lichen.js'
import { fanMesh } from './palm.js'
import { sprays } from './sprays.js'
import {
  Color,
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Vector3 as V,
} from 'three'
import { reproductive, revolve } from './organs.js'
import { bladePoint } from './grow.js'

function surface(group, name) {
  const positions = [],
    colors = [],
    indices = []
  function vertex(v, color, light) {
    positions.push(v.x, v.y, v.z)
    colors.push(color.r * light, color.g * light, color.b * light)
    return positions.length / 3 - 1
  }
  function geometry() {
    const geom = new BufferGeometry()
    geom.setAttribute('position', new Float32BufferAttribute(positions, 3))
    geom.setAttribute('color', new Float32BufferAttribute(colors, 3))
    geom.setIndex(indices)
    geom.computeVertexNormals()
    return geom
  }
  function finish() {
    if (!indices.length) return
    const mesh = new Mesh(
      geometry(),
      new MeshStandardMaterial({ vertexColors: true, roughness: 0.86, side: DoubleSide }),
    )
    mesh.name = name
    group.add(mesh)
  }
  return { vertex, indices, finish, geometry }
}
export function meshPlant(plant, preview = false, grassRepeat = false) {
  const group = new Group()
  group.name = 'Plantae'
  group.userData = { version: 1, seed: plant.seed, parameters: plant.parameters }
  if (plant.condition) group.userData.condition = plant.condition
  if (plant.mat)
    matSurface(
      plant,
      surface(group, 'Substrate'),
      surface(group, 'Thallus'),
      surface(group, 'Apothecia'),
      preview,
    )
  const stems = surface(group, plant.mat ? 'Lichen branches' : 'Shoots')
  const retained = surface(group, 'Standing dead wood')
  const felled = surface(group, 'Downed stems')
  const blades = surface(group, 'Blades')
  const organs = surface(group, 'Reproductive organs')
  const spines = surface(group, 'Spines')
  const runners = surface(group, 'Clonal stems')
  const spineColor = new Color(0xb48647)
  for (const { pts, radii, color, order, ribs = 0, kind, dead, felled: down } of plant.axes) {
    const stem = down ? felled : dead ? retained : kind ? runners : stems
    const sides =
      plant.foliage?.kind === 'fan'
        ? preview
          ? 8
          : 16
        : ribs > 0.28
          ? 24
          : preview
            ? 4
            : order === 0
              ? 12
              : 6
    let side = new V(1, 0, 0),
      prev
    for (let j = 0; j < pts.length; j++) {
      if (grassRepeat && !kind && j % 4 && j !== pts.length - 1) continue
      const tangent = pts[Math.min(j + 1, pts.length - 1)]
        .clone()
        .sub(pts[Math.max(0, j - 1)])
        .normalize()
      if (Math.abs(side.dot(tangent)) > 0.999)
        side.set(0, Math.abs(tangent.y) < 0.9 ? 1 : 0, Math.abs(tangent.y) < 0.9 ? 0 : 1)
      side.addScaledVector(tangent, -side.dot(tangent)).normalize()
      if (!preview && !kind && !order && plant.foliage?.name === 'Bamboo' && j > 0 && j < pts.length - 1) {
        const r = radii[j]
        revolve(
          stem,
          pts[j],
          tangent,
          [
            [0, r, 0.67],
            [0.22 * r, 1.14 * r, 1],
            [0.47 * r, r, 0.81],
          ],
          sides,
          color,
        )
      }
      const ring = []
      for (let k = 0; k < sides; k++) {
        const radial = side.clone().applyAxisAngle(tangent, (2 * Math.PI * k) / sides)
        const pos = pts[j].clone().addScaledVector(radial, radii[j] * (1 + ribs * (k % 2 ? -0.12 : 0.12)))
        if (!preview && ribs > 0.28 && j > 0 && j < pts.length - 1 && k % 4 === 0) {
          const length = Math.min(plant.env.reach * 0.036, radii[j] * 0.9)
          revolve(
            spines,
            pos,
            radial,
            [
              [0, length * 0.12, 0.51],
              [length, 0, 1.3],
            ],
            4,
            spineColor,
          )
        }
        ring.push(stem.vertex(pos, color, 0.55 + (0.53 * j) / pts.length + 0.08 * (k % 2)))
      }
      for (let k = 0; k < sides; k++) {
        const b = (k + 1) % sides
        if (prev) stem.indices.push(prev[k], prev[b], ring[k], ring[k], prev[b], ring[b])
        if (!preview && k > 0 && b !== 0) {
          if (j === 0) stem.indices.push(ring[0], ring[b], ring[k])
          if (j === pts.length - 1) stem.indices.push(ring[0], ring[k], ring[b])
        }
      }
      prev = ring
    }
  }
  if (plant.foliage?.kind === 'fan') {
    group.userData.fronds = []
  } else if (plant.foliage) sprays(group, surface(group, 'Blades'), plant, preview)
  for (const leaf of plant.leaves) {
    if (leaf.fan && !leaf.juvenile) {
      const stats = fanMesh(blades, leaf, preview, !plant.foliage)
      if (group.userData.fronds) group.userData.fronds.push({ ...stats, dry: leaf.fan.dry })
      continue
    }
    if (plant.foliage && !leaf.juvenile) continue
    const { color } = leaf
    const steps = leaf.form === 'Kelp' ? (preview ? 7 : 16) : preview ? 3 : plant.env.submerged ? 10 : 6
    if (!preview && leaf.form === 'Kelp' && !leaf.juvenile) {
      const r = Math.min(0.015, leaf.len * 0.026)
      revolve(
        blades,
        leaf.origin,
        leaf.dir,
        [
          [0, 0.18 * r, 0.56],
          [1.3 * r, r, 0.86],
          [2.1 * r, r, 1],
          [3.3 * r, 0, 1.18],
        ],
        7,
        color,
      )
    }
    const base = blades.vertex(leaf.origin, color, 0.53)
    let prev
    for (let j = 1; j < steps; j++) {
      const t = j / steps
      const row = (preview ? [-1, 1] : [-1, 0, 1]).map((u) =>
        blades.vertex(
          bladePoint(leaf, t, u, plant.env.submerged),
          color,
          0.67 + 0.53 * t + (u === 0 ? 0.22 : 0),
        ),
      )
      for (let k = 0; k < row.length - 1; k++) {
        if (!prev) blades.indices.push(base, row[k + 1], row[k])
        else blades.indices.push(prev[k], prev[k + 1], row[k], row[k], prev[k + 1], row[k + 1])
      }
      prev = row
    }
    const tip = blades.vertex(bladePoint(leaf, 1, 0, plant.env.submerged), color, 1.34)
    for (let k = 0; k < prev.length - 1; k++) blades.indices.push(prev[k], prev[k + 1], tip)
  }
  reproductive(organs, plant, preview)
  organs.finish()
  spines.finish()
  runners.finish()
  felled.finish()
  retained.finish()
  stems.finish()
  blades.finish()
  return group
}
// These are the released shoots themselves. Keep them distinct from the
// long-term turnover sample, which represents many replacement plants.
export function meshDrops(plant, preview = false) {
  const leaves = plant.foliage
    ? plant.shed.leaves
    : plant.shed.leaves.map((l) => {
        const scale = 1 - 0.65 * plant.env.wood * plant.env.habit
        return { ...l, len: l.len * scale, half: l.half * scale }
      })
  const group = meshPlant(
    {
      ...plant,
      foliage: null,
      axes: plant.shed.axes,
      leaves,
      organs: [],
      env: { ...plant.env, submerged: 0 },
    },
    preview,
  )
  group.name = 'Shed material'
  for (const child of group.children)
    child.name = child.name === 'Blades' ? 'Fallen leaves' : 'Fallen branches and sticks'
  return group
}
export function dispose(group) {
  for (const mesh of group.children) {
    if (mesh.isInstancedMesh) mesh.dispose()
    mesh.geometry.dispose()
    mesh.material.dispose()
  }
}

// Expand a group of placements into one draw per plant part. A leafy
// shoot can already be instanced, so compose both transforms and retain
// its per-shoot pigment. The returned group owns the prototype's buffers.
export function instancePlant(prototype, placements) {
  const group = new Group()
  const base = new Matrix4(),
    local = new Matrix4(),
    world = new Matrix4()
  const color = new Color()
  for (const part of prototype.children) {
    const count = part.isInstancedMesh ? part.count : 1
    const batch = new InstancedMesh(part.geometry, part.material, count * placements.length)
    batch.name = part.name
    batch.userData = { ...part.userData }
    let i = 0
    for (const { x, y = 0, z, turn } of placements) {
      base.makeRotationY(turn).setPosition(x, y, z)
      for (let j = 0; j < count; j++, i++) {
        if (part.isInstancedMesh) {
          part.getMatrixAt(j, local)
          batch.setMatrixAt(i, world.multiplyMatrices(base, local))
          if (part.instanceColor) {
            part.getColorAt(j, color)
            batch.setColorAt(i, color)
          }
        } else batch.setMatrixAt(i, base)
      }
    }
    if (part.isInstancedMesh) part.dispose()
    group.add(batch)
  }
  return group
}
