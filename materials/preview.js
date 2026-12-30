import { worldTiling } from './tiling.js'
import {
  ShaderChunk,
  Box3,
  DataTexture,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  OrthographicCamera,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
  LinearMipmapLinearFilter,
  LinearFilter,
  PCFShadowMap,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

// The inspector owns its live model. Clone transforms and instance buffers
// for the preview without reparenting it or disposing shared geometry.
export function studio(canvas) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setSize(768, 768, false)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  const camera = new OrthographicCamera()
  const controls = new OrbitControls(camera, canvas)
  controls.maxPolarAngle = Math.PI * 0.493
  const scene = new Scene()
  const sun = new DirectionalLight(0xfff6de, 2.6)
  sun.castShadow = true
  sun.shadow.mapSize.set(1536, 1536)
  sun.shadow.normalBias = 0
  sun.shadow.bias = -0.00035
  scene.add(new HemisphereLight(0xe8f4ff, 0xffddc2, 1.75), sun, sun.target)
  const floor = new Mesh(new PlaneGeometry(1, 1, 160, 160), new MeshStandardMaterial())
  const configureTiling = worldTiling(floor.material, ShaderChunk)
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  scene.add(floor)
  const draw = () => renderer.render(scene, camera)
  controls.addEventListener('change', draw)
  let model, owned, span
  const slots = {
    map: 'albedo',
    normalMap: 'normal',
    roughnessMap: 'roughness',
    aoMap: 'ao',
    displacementMap: 'height',
  }
  function clear() {
    if (!model) return
    scene.remove(model)
    model.traverse((o) => {
      if (o.isInstancedMesh) o.dispose()
      if (owned && o.isMesh) {
        o.geometry.dispose()
        o.material.dispose()
      }
    })
    model = null
    for (const k of Object.keys(slots)) {
      floor.material[k]?.dispose()
      floor.material[k] = null
    }
    renderer.renderLists.dispose()
    renderer.clear()
  }
  function set(create) {
    clear()
    const input = create(Group)
    owned = input.owned
    model = owned ? input.object : input.object.clone()
    model.traverse((o) => {
      if (o.isMesh) o.castShadow = true
    })
    scene.add(model)
    const bounds = new Box3().setFromObject(model)
    const size = bounds.getSize(new Vector3())
    span = bounds.isEmpty() ? 1 : Math.max(size.x, size.y, size.z, 0.0001)
    const center = bounds.getCenter(new Vector3())
    if (model.userData.quadrat) center.x = center.z = 0
    const side = model.userData.quadrat ? Math.max(1.45 * span, model.userData.quadrat * 1.17) : 1.35 * span
    floor.scale.set(side, side, 1)
    floor.position.set(center.x, -0.0003 * span, center.z)
    sun.target.position.copy(center)
    sun.position.set(-2, 4, 1).multiplyScalar(span).add(center)
    Object.assign(sun.shadow.camera, {
      left: -span,
      right: span,
      top: span,
      bottom: -span,
      near: 0.01 * span,
      far: 8 * span,
    })
    sun.shadow.camera.updateProjectionMatrix()
    // Fit the actual arrangement. Project member bounds individually so a
    // tall plant near the front does not get cropped at ground level.
    const forward = new Vector3(0.8, model.userData.grove ? 1.16 : 2.1, 2.5).normalize()
    const right = new Vector3().crossVectors(camera.up, forward).normalize()
    const up = new Vector3().crossVectors(forward, right)
    let r = 0.535 * span
    for (const part of model.isGroup ? model.children : [model]) {
      const bounds = new Box3().setFromObject(part)
      if (bounds.isEmpty()) continue
      const offset = bounds.getCenter(new Vector3()).sub(center)
      const half = bounds.getSize(new Vector3()).multiplyScalar(0.5)
      for (const v of [up, right]) {
        const extent =
          Math.abs(offset.dot(v)) + half.x * Math.abs(v.x) + half.y * Math.abs(v.y) + half.z * Math.abs(v.z)
        r = Math.max(r, 1.06 * extent)
      }
    }
    Object.assign(camera, {
      left: -r,
      right: r,
      top: r,
      bottom: -r,
      near: 0.001 * span,
      far: 10 * span,
      zoom: 1,
    })
    camera.position
      .copy(forward)
      .multiplyScalar(3.36 * span)
      .add(center)
    camera.updateProjectionMatrix()
    controls.target.copy(center)
    controls.update()
    controls.saveState()
  }
  function paint(maps, recipe, relief, seed, useWorld) {
    const meters = recipe.tileMeters ?? 1
    const repeat = floor.scale.x / meters
    configureTiling(seed, meters, useWorld)
    for (const [k, channel] of Object.entries(slots)) {
      const a = maps[channel]
      const n = Math.sqrt(a.length / 4)
      const tex = new DataTexture(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), n, n)
      tex.flipY = true
      tex.generateMipmaps = true
      tex.minFilter = LinearMipmapLinearFilter
      tex.magFilter = LinearFilter
      tex.wrapS = tex.wrapT = RepeatWrapping
      tex.repeat.set(repeat, repeat)
      // Keep texture coordinates tied to the world when the plane is recentered.
      tex.offset.set(
        0.5 - 0.5 * repeat + floor.position.x / meters,
        0.5 - 0.5 * repeat - floor.position.z / meters,
      )
      tex.anisotropy = 4
      if (k === 'map') tex.colorSpace = SRGBColorSpace
      tex.needsUpdate = true
      floor.material[k]?.dispose()
      floor.material[k] = tex
    }
    // Keep displacement shallow below the resting plane. The normal map
    // supplies the unresolved relief when many tiles fit in the scene.
    // The preview has 160 subdivisions. Undersampling a dense height map
    // creates a regular false ridge pattern beneath large rock fields.
    const samplesPerTile = floor.geometry.parameters.widthSegments / repeat
    const resolved =
      recipe.source?.composition || model.userData.quadrat ? Math.min(1, (samplesPerTile / 36) ** 2) : 1
    floor.material.displacementScale =
      resolved * Math.min(0.013 * span, (recipe.depth * (recipe.tileMeters ?? 1) * relief) / 100)
    floor.material.displacementBias = -0.53 * floor.material.displacementScale
    floor.material.metalness = recipe.metalness ?? 0
    floor.material.needsUpdate = true
    draw()
  }
  return { set, paint, clear, fit: () => controls.reset() }
}
