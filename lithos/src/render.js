import {
  Box3,
  Vector3,
  Scene,
  OrthographicCamera,
  WebGLRenderer,
  HemisphereLight,
  DirectionalLight,
  Mesh,
  PlaneGeometry,
  CanvasTexture,
  MeshBasicMaterial,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { specimen } from './rock.js'

function lightbox() {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true })
  const scene = new Scene(),
    camera = new OrthographicCamera()
  const sun = new DirectionalLight(0xfff3df, 2.45),
    edge = new DirectionalLight(0xd7e6ff, 1.7)
  sun.position.set(-4, 6, 2.8)
  edge.position.set(2, 3, -4)
  scene.add(sun, edge, new HemisphereLight(0xe9f1ff, 0xfce5cf, 1.37))
  const tex = document.createElement('canvas')
  tex.width = tex.height = 128
  const ctx = tex.getContext('2d'),
    g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, '#392d27aa')
  g.addColorStop(0.56, '#392d2740')
  g.addColorStop(1, '#392d2700')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  const shadow = new Mesh(
    new PlaneGeometry(),
    new MeshBasicMaterial({ map: new CanvasTexture(tex), transparent: true, depthWrite: false }),
  )
  shadow.rotation.x = -Math.PI / 2
  scene.add(shadow)
  const footprints = []
  let current
  function frame(scale = 0) {
    const { width, height } = renderer.domElement
    const aspect = width / height
    const bounds = new Box3().setFromObject(current),
      center = bounds.getCenter(new Vector3()),
      size = bounds.getSize(new Vector3())
    const elevation = current.isGroup ? 1.25 : 0.5
    const dist =
      scale ||
      1.12 *
        Math.max(
          (size.y + elevation * (Math.abs(size.x * 0.36) + size.z) * 0.81) / Math.hypot(1, elevation),
          (0.85 * size.x + 0.45 * size.z) / aspect,
        )
    shadow.position.set(center.x, -dist * 0.006, center.z)
    shadow.scale.set(size.x * 1.28, size.z * 1.22, 1)
    shadow.visible = !current.isGroup
    if (current.isGroup) {
      for (const [i, o] of current.children.entries()) {
        const s = (footprints[i] ??= shadow.clone())
        if (!s.parent) scene.add(s)
        const dims = o.geometry.boundingBox.getSize(new Vector3())
        s.visible = true
        s.scale.set(dims.x * 1.45, dims.z * 1.4, 1)
        s.rotation.order = 'YXZ'
        s.rotation.y = o.rotation.y
        s.position.set(o.position.x, -dist * 0.0001, o.position.z)
      }
    }
    camera.position
      .set(0.54, elevation, 1)
      .normalize()
      .multiplyScalar(dist * 4)
      .add(center)
    Object.assign(camera, {
      left: (-dist * aspect) / 2,
      right: (dist * aspect) / 2,
      bottom: -dist / 2,
      top: dist / 2,
      near: 0.0001 * dist,
      far: dist * 9,
      zoom: 1,
    })
    camera.lookAt(center)
    camera.updateProjectionMatrix()
    return center
  }
  function clear() {
    if (!current) return
    scene.remove(current)
    for (const s of footprints) s.visible = false
    current.traverse((o) => {
      if (o.isMesh) {
        o.geometry.dispose()
        o.material.dispose()
      }
    })
    current = null
  }
  return {
    renderer,
    scene,
    camera,
    frame,
    clear,
    put(o) {
      clear()
      current = o
      scene.add(o)
    },
    draw() {
      renderer.render(scene, camera)
    },
  }
}

let mini
export function thumbnail(canvas, seed, p, scale, level) {
  mini ??= lightbox()
  const { renderer } = mini
  if (renderer.domElement.width !== canvas.width || renderer.domElement.height !== canvas.height)
    renderer.setSize(canvas.width, canvas.height, false)
  mini.put(specimen(seed, p, level))
  mini.frame(scale)
  mini.draw()
  canvas.getContext('2d').drawImage(renderer.domElement, 0, 0)
  mini.clear()
}

export function viewer(stage, bar) {
  const box = lightbox(),
    { camera, renderer } = box
  const controls = new OrbitControls(camera, renderer.domElement)
  stage.prepend(renderer.domElement)
  let active = false
  function draw() {
    if (!active) return
    const mPerPx = (camera.right - camera.left) / stage.clientWidth / camera.zoom
    const wanted = 105 * mPerPx
    const unit = 10 ** Math.floor(Math.log10(wanted))
    const length = unit * (wanted / unit >= 5 ? 5 : wanted / unit >= 2 ? 2 : 1)
    bar.style.width = length / mPerPx + 'px'
    const [factor, label] =
      length >= 1 ? [1, 'm'] : length >= 0.01 ? [100, 'cm'] : length >= 0.001 ? [1000, 'mm'] : [1e6, 'µm']
    bar.textContent = +(length * factor).toPrecision(3) + ' ' + label
    box.draw()
  }
  function fit() {
    if (!active || !stage.clientWidth) return
    const dpr = Math.min(devicePixelRatio, 2)
    renderer.setSize(stage.clientWidth * dpr, stage.clientHeight * dpr, false)
    controls.target.copy(box.frame())
    controls.update()
    draw()
  }
  controls.addEventListener('change', draw)
  new ResizeObserver(fit).observe(stage)
  return {
    show(o, keep = false) {
      box.put(o)
      active = true
      if (keep && !o.isGroup) draw()
      else fit()
    },
    clear() {
      active = false
      box.clear()
      renderer.renderLists.dispose()
    },
    fit,
  }
}
