// Bundled directly from the working tree for each comparison. The plant
// and its measurements come from the same JS objects as the inspector.
import {
  AmbientLight,
  Box3,
  DirectionalLight,
  Group,
  HemisphereLight,
  OrthographicCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three'
import { grow } from '../src/grow.js'
import { meshDrops, meshPlant } from '../src/mesh.js'
import { stand } from '../src/stand.js'
import { addGrass, grassPatch, prairieGrass } from '../src/prairie.js'
import { litter } from '../src/litter.js'

window.reference = ({ seed, p, s, size, azimuth, elevation, scale, drops, host }) => {
  const patch = s.mode === 'Solo' ? null : stand(seed, p, s.mode, s.shelter)
  const members = patch?.members ?? [{ seed, params: p, x: 0, z: 0 }]
  const plants = members.map((m) => grow(m.seed, m.params, m.site))
  const group = new Group()
  const stats = {
    reachM: plants[0].env.reach,
    plants: members.length,
    axes: 0,
    live: 0,
    pending: 0,
    shed: 0,
    organs: 0,
  }
  for (const [i, plant] of plants.entries()) {
    const { x, z } = members[i]
    const mesh = meshPlant(plant, i !== 0)
    if (!host && plant.mat) mesh.remove(mesh.getObjectByName('Substrate'))
    mesh.position.set(x, 0, z)
    group.add(mesh)
    stats.axes += plant.axes.length + plant.shed.axes.length
    stats.live += plant.leaves.length
    stats.pending += plant.condition.pending ?? 0
    stats.shed += plant.shed.leaves.length
    stats.organs += plant.mat?.discs.length ?? plant.organs.length
    if (!drops || plant.mat) continue
    const debris = s.years
      ? meshPlant(litter(plant, s.years, s.decay, s.woodDecay).fallen, true)
      : meshDrops(plant, true)
    debris.position.set(x, 0, z)
    group.add(debris)
  }
  if (patch && prairieGrass(p, plants[0].env)) {
    const sources = members.map(({ x, z }, index) => ({
      index,
      x,
      z,
      reach: plants[index].env.reach,
      water: plants[index].env.water,
    }))
    const copies = grassPatch(seed, patch.side, sources, s.grassDensity)
    addGrass(group, plants, copies)
    stats.plants += copies.length
    stats.drawnBlades = stats.live + copies.reduce((sum, spot) => sum + plants[spot.source].leaves.length, 0)
  }

  // The target sets the framing. Retain its projection when the port changes.
  const box = new Box3().setFromObject(group)
  const center = box.getCenter(new Vector3())
  const span = box.getSize(new Vector3())
  const angle = (azimuth * Math.PI) / 180,
    pitch = (elevation * Math.PI) / 180
  const eye = new Vector3(
    Math.sin(angle) * Math.cos(pitch),
    Math.sin(pitch),
    Math.cos(angle) * Math.cos(pitch),
  )
  const right = new Vector3(Math.cos(angle), 0, -Math.sin(angle))
  const up = eye.clone().cross(right)
  const extent = (v) => Math.abs(v.x) * span.x + Math.abs(v.y) * span.y + Math.abs(v.z) * span.z
  const width = scale || 1.08 * Math.max(0.001, extent(right), extent(up))
  const depth = Math.max(width, span.length())
  const camera = new OrthographicCamera(-width / 2, width / 2, width / 2, -width / 2, 0.01 * depth, 4 * depth)
  camera.position.copy(center).addScaledVector(eye, 2 * depth)
  camera.up.copy(up)
  camera.lookAt(center)
  const scene = new Scene()
  const key = new DirectionalLight(0xfff4dc, 2.15)
  key.position.set(-4, 6, 3)
  const rim = new DirectionalLight(0xf8ffde, 1.23)
  rim.position.set(2, 4, -4)
  scene.add(group, new HemisphereLight(0xfaffff, 0xf5dcc1, 1.6), key, rim, new AmbientLight(0xffffff, 0.35))
  const renderer = new WebGLRenderer({ antialias: false })
  renderer.setSize(size * 2, size * 2)
  renderer.setClearColor(0xf2f1ea)
  renderer.render(scene, camera)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  canvas.getContext('2d').drawImage(renderer.domElement, 0, 0, size, size)
  const png = canvas.toDataURL()
  renderer.dispose()
  return {
    png,
    stats,
    camera: { size, azimuth, elevation, scale: width, center: [center.dot(right), center.dot(up)] },
  }
}
