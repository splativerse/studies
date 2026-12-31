import { orthographicGuide } from '../../scale.js'
import {
  AmbientLight,
  Box3,
  DirectionalLight,
  HemisphereLight,
  OrthographicCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { dispose, meshPlant, meshDrops } from './mesh.js'
import { grow } from './grow.js'

function studio() {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true })
  const scene = new Scene(),
    camera = new OrthographicCamera()
  const key = new DirectionalLight(0xfff4dc, 2.15)
  key.position.set(-4, 6, 3)
  scene.add(new HemisphereLight(0xfaffff, 0xf5dcc1, 1.6), key, new AmbientLight(0xffffff, 0.35))
  const rim = new DirectionalLight(0xf8ffde, 1.23)
  rim.position.set(2, 4, -4)
  scene.add(rim)
  return { renderer, scene, camera }
}

function frame(camera, group, aspect, scale = 0, tilt = 0.31, debris = null) {
  const bounds = new Box3().setFromObject(group)
  if (debris) bounds.expandByObject(debris)
  const center = bounds.getCenter(new Vector3()),
    size = bounds.getSize(new Vector3())
  const length =
    scale ||
    1.12 * Math.max(size.y + tilt * 0.57 * size.z, (Math.hypot(size.x, size.z) * 0.88) / aspect, 0.001)
  if (scale) center.y = length * 0.39
  const h = length / 2
  Object.assign(camera, {
    left: -h * aspect,
    right: h * aspect,
    bottom: -h,
    top: h,
    near: 0.001 * length,
    far: 15 * length,
    zoom: 1,
  })
  camera.position
    .set(0.42, tilt, 1)
    .normalize()
    .multiplyScalar(4 * length)
    .add(center)
  camera.lookAt(center)
  camera.updateProjectionMatrix()
  return center
}
let preview
export function thumbnail(canvas, seed, p, scale) {
  preview ??= studio()
  const { scene, camera, renderer } = preview
  const plant = grow(seed, p)
  const model = meshPlant(plant, true)
  scene.add(model)
  const drops =
    p.age > 50 && (plant.shed.axes.length || plant.shed.leaves.length) ? meshDrops(plant, true) : null
  if (drops) scene.add(drops)
  if (renderer.domElement.width !== canvas.width || renderer.domElement.height !== canvas.height)
    renderer.setSize(canvas.width, canvas.height, false)
  frame(
    camera,
    model,
    canvas.width / canvas.height,
    scale,
    plant.mat ? (plant.mat.bark ? 0.18 : 1.15) : scale ? 0.31 : 0.26 + 0.28 * (1 - plant.env.lift),
    drops,
  )
  renderer.render(scene, camera)
  canvas.getContext('2d').drawImage(renderer.domElement, 0, 0)
  const bounds = new Box3().setFromObject(plant.mat ? model.getObjectByName('Thallus') : model)
  const size = bounds.getSize(new Vector3())
  const m = plant.mat ? Math.max(...size.toArray()) : size.y
  scene.remove(model)
  dispose(model)
  if (drops) {
    scene.remove(drops)
    dispose(drops)
  }
  return (
    (m < 1 ? +(m * 100).toPrecision(2) + ' cm' : +m.toPrecision(3) + ' m') + (plant.mat ? ' span' : ' tall')
  )
}

export function viewer(stage) {
  const { scene, camera, renderer } = studio()
  const controls = new OrbitControls(camera, renderer.domElement)
  const draw = () => {
    renderer.render(scene, camera)
    orthographicGuide(stage, camera)
  }
  controls.addEventListener('change', draw)
  stage.append(renderer.domElement)
  let model
  function fit() {
    const w = stage.clientWidth,
      h = stage.clientHeight
    if (!model || !w || !h) return
    renderer.setSize(w * Math.min(2, devicePixelRatio), h * Math.min(2, devicePixelRatio), false)
    const host = model.userData.parameters?.extension
    controls.target.copy(
      frame(camera, model, w / h, 0, host === 'Rock outcrop' ? 1.12 : host === 'Tree bark' ? 0.17 : 0.31),
    )
    controls.update()
    draw()
  }
  function clear() {
    if (!model) return
    scene.remove(model)
    model.traverse((obj) => {
      if (obj.isMesh) {
        if (obj.isInstancedMesh) obj.dispose()
        obj.geometry.dispose()
        obj.material.dispose()
      }
    })
    model = null
    renderer.renderLists.dispose()
  }
  new ResizeObserver(fit).observe(stage)
  return {
    fit,
    draw,
    clear,
    show(group, preserve = false) {
      const keep = preserve && model
      clear()
      model = group
      scene.add(group)
      if (keep) draw()
      else fit()
    },
  }
}
