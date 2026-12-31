import { orthographicGuide } from '../scale.js'
import { channelInfo, channels, displacementPerTile } from './bake.js'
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
  const context = canvas.getContext('webgl2', { antialias: true, alpha: true })
  if (!context) return null
  const renderer = new WebGLRenderer({ canvas, context, antialias: true, alpha: true })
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
  const ambient = new HemisphereLight(0xe8f4ff, 0xffddc2, 1.75)
  scene.add(ambient, sun, sun.target)
  const floor = new Mesh(new PlaneGeometry(1, 1, 160, 160), new MeshStandardMaterial())
  const configureTiling = worldTiling(floor.material, ShaderChunk)
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  scene.add(floor)
  const draw = () => {
    renderer.render(scene, camera)
    orthographicGuide(canvas.parentElement, camera)
  }
  controls.addEventListener('change', draw)
  let model, owned, span
  // Relight is a top-down view of the same material. Separate transforms
  // keep the orbit camera, shadows and specimen placement intact.
  const swatch = new Scene()
  const key = new DirectionalLight(sun.color, sun.intensity)
  const tile = new Mesh(new PlaneGeometry(), floor.material)
  tile.rotation.x = floor.rotation.x
  const top = new OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0.1, 2)
  top.position.y = 1
  top.rotation.x = -Math.PI / 2
  swatch.add(ambient.clone(), key, tile)

  let uploaded
  function releaseMaps() {
    for (const { slot } of Object.values(channelInfo)) {
      floor.material[slot]?.dispose()
      floor.material[slot] = null
    }
    uploaded = null
  }
  function clearModel() {
    if (model) {
      scene.remove(model)
      model.traverse((o) => {
        if (o.isInstancedMesh) o.dispose()
        if (owned && o.isMesh) {
          o.geometry.dispose()
          o.material.dispose()
        }
      })
      model = null
    }
    renderer.renderLists.dispose()
    renderer.clear()
  }
  function clear() {
    clearModel()
    releaseMaps()
  }
  function set(create) {
    clearModel()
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
    if (model.userData.quadrat || model.userData.groundSide) center.x = center.z = 0
    // An explicitly sampled footprint ends at the last row of grass.
    // Foliage can overhang it without enlarging the plot into bare ground.
    const side =
      model.userData.groundSide ??
      (model.userData.quadrat ? Math.max(1.45 * span, model.userData.quadrat * 1.17) : 1.35 * span)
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
    const forward = new Vector3(
      0.8,
      model.userData.grove ? 1.16 : model.userData.groundSide ? 1.48 : 2.1,
      2.5,
    ).normalize()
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
      zoom: model.userData.groundSide ? 1.12 : 1,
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
  function bind(maps, recipe, seed, world, repeat, offsetX, offsetY, displacement, settings) {
    const material = floor.material
    configureTiling(seed, recipe.tileMeters ?? 1, world, settings)
    // Moving the light, changing the comparison or toggling 2×2 only
    // changes uniforms. Keep the five images resident until the next bake.
    if (maps !== uploaded) {
      releaseMaps()
      for (const channel of channels) {
        const { slot, space } = channelInfo[channel]
        const a = maps[channel]
        const n = Math.sqrt(a.length / 4)
        const tex = new DataTexture(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), n, n)
        tex.flipY = true
        tex.generateMipmaps = true
        tex.minFilter = LinearMipmapLinearFilter
        tex.magFilter = LinearFilter
        tex.wrapS = tex.wrapT = RepeatWrapping
        tex.anisotropy = 4
        if (space === 'sRGB') tex.colorSpace = SRGBColorSpace
        tex.needsUpdate = true
        material[slot] = tex
      }
      material.needsUpdate = true
      uploaded = maps
    }
    for (const { slot } of Object.values(channelInfo)) {
      material[slot].repeat.set(repeat, repeat)
      material[slot].offset.set(offsetX, offsetY)
    }
    material.displacementScale = displacement
    material.displacementBias = -0.53 * displacement
    material.metalness = recipe.metalness ?? 0
  }
  function relight(maps, recipe, seed, [x, y], repeat) {
    // A flat swatch shows the exact tile boundaries. Height still drives
    // the baked normals and occlusion. The image top points towards -Z.
    bind(maps, recipe, seed, false, repeat, 0, 0, 0)
    key.position.set(x, 0.63, -y)
    renderer.render(swatch, top)
    return canvas
  }
  function paint(maps, recipe, settings, seed, useWorld) {
    const meters = recipe.tileMeters ?? 1
    const repeat = floor.scale.x / meters
    // Fade unresolved displacement before vertex sampling produces false
    // ridges. The same physical resolution rule applies to every study.
    const samplesPerTile = floor.geometry.parameters.widthSegments / repeat
    const resolved = Math.min(1, (samplesPerTile / 36) ** 2)
    const displacement =
      resolved * Math.min(0.013 * span, meters * displacementPerTile(recipe, settings.relief))
    bind(
      maps,
      recipe,
      seed,
      useWorld,
      repeat,
      0.5 - 0.5 * repeat + floor.position.x / meters,
      0.5 - 0.5 * repeat - floor.position.z / meters,
      displacement,
      settings,
    )
    draw()
  }
  return { set, paint, relight, clear }
}
