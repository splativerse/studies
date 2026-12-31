import { scaleGuide } from '../../scale.js'
import { fitSurface, reconstruct, errors, blend, layout } from './gaussian.js'
import { fragment, ripples } from './optics.js'
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { liquids, clamp } from './model.js'
import { field } from './field.js'

// Open surface in SI coordinates. Shared by the animated view and glTF.
function surface(p, n, shader) {
  const geo = new T.PlaneGeometry(p.span, p.span, n, n).rotateX(-Math.PI / 2)
  const pos = geo.attributes.position
  const color = new T.BufferAttribute(new Float32Array(pos.count * 3), 3)
  geo.setAttribute('color', color)
  const [, , , , , ior, deep, tint] = liquids[p.fluid],
    a = new T.Color(deep),
    b = new T.Color(tint)
  const layer = new T.BufferAttribute(new Float32Array(pos.count * 3), 3)
  if (shader) geo.setAttribute('surfaceLayer', layer)
  let spectrum
  const lava = p.fluid === 'basalt'
  const mat = shader
    ? new T.ShaderMaterial({
        side: T.DoubleSide,
        vertexColors: true,
        uniforms: {
          span: { value: p.span },
          eta: { value: ior },
          detail: { value: 0 },
          waves: { value: [] },
          r0: { value: ((ior - 1) / (ior + 1)) ** 2 },
          lava: { value: lava ? 1 : 0 },
        },
        vertexShader: `attribute vec3 surfaceLayer; varying vec3 layer; varying vec3 N,C,P;
  void main(){
   layer=surfaceLayer; N=normal; C=color; P=position;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`,
        fragmentShader: fragment,
      })
    : new T.MeshStandardMaterial({ side: T.DoubleSide, vertexColors: true, roughness: lava ? 0.62 : 0.17 })
  const mesh = new T.Mesh(geo, mat)
  mesh.name = 'Liquid surface'
  const rgb = new T.Color()
  function update({ h, foam, ice, bed, transport }, seed = 0, time = 0, detail = 0) {
    if (shader) {
      spectrum ??= ripples(p, seed, transport?.env)
      mat.uniforms.waves.value = spectrum.modes
      mat.uniforms.detail.value = detail
      spectrum.modes.forEach(
        (m, i) => (m.w = spectrum.offsets[i] - ((spectrum.phase[i] * time) % (Math.PI * 2))),
      )
    }
    for (let i = 0; i < h.length; i++) {
      pos.setY(i, h[i])
      const heat = foam[i]
      const strength = clamp(0.25 + (5 * h[i]) / p.span + 0.06 * geo.attributes.uv.getY(i))
      rgb.copy(a).lerp(b, lava ? heat : strength)
      if (lava) rgb.g += 0.62 * heat ** 5
      else if (p.form !== 5) rgb.lerp(white, 0.91 * heat)
      if (ice?.[i]) rgb.lerp(frost, ice[i])
      if (shader) layer.setXYZ(i, heat, ice?.[i] ?? 0, bed?.[i] ?? p.depth)
      color.setXYZ(i, rgb.r, rgb.g, rgb.b)
    }
    pos.needsUpdate = color.needsUpdate = true
    layer.needsUpdate = true
    geo.computeVertexNormals()
    geo.boundingSphere = null
  }
  return {
    mesh,
    update,
    dispose() {
      geo.dispose()
      mat.dispose()
    },
  }
}
const frost = new T.Color(0xc8e7ed)
const white = new T.Color('#f2fff9')
export function viewer(node, orbit, notify = () => {}) {
  let mode = 'source',
    budget = 1024,
    source,
    coarse,
    params,
    seedValue,
    clock,
    fit,
    shown,
    detail = true
  function compute() {
    if (fit) return fit
    const rows = fitSurface(frame, params, seedValue, budget)
    const surface = reconstruct(rows, span, 64)
    surface.transport = frame.transport
    if (frame.bed) {
      surface.bed = new Float32Array(65 ** 2)
      for (let z = 0, i = 0; z <= 64; z++)
        for (let x = 0; x <= 64; x++, i++)
          surface.bed[i] =
            frame.bed[Math.round((x * frame.n) / 64) + (frame.n + 1) * Math.round((z * frame.n) / 64)]
    }
    fit = { surface, rows, stats: errors(frame, surface, span) }
    return fit
  }
  function apply() {
    const distance = camera.position.length() / span
    let t = mode === 'source' ? 1 : mode === 'gaussian' ? 0 : clamp((1.68 - distance) / 0.86)
    t = t * t * (3 - 2 * t)
    if (shown === t) return
    shown = t
    if (t < 1) compute()
    if (!t) coarse ??= surface(params, 64, true)
    const next = t ? source : coarse
    if (item !== next) {
      scene.remove(item.mesh)
      scene.add(next.mesh)
      item = next
    }
    const v = t === 1 ? frame : !t ? fit.surface : blend(frame, fit.surface, t)
    item.update(v, seedValue, clock, detail ? t : 0)
    notify(t, t === 1 ? null : fit.stats)
  }
  function configure(method, count, near) {
    if (count !== budget) fit = null
    mode = method
    budget = count
    detail = near
    shown = null
    draw()
  }
  function snapshot() {
    const { stats, rows } = compute()
    return {
      layout,
      stats,
      units:
        'Y up. Positions and one-sigma radii in metres. Tilt is dy/dx and dy/dz. Normalize weighted tangent heights over XZ within 3.5 sigma.',
      rows: Array.from({ length: budget }, (_, j) =>
        Array.from(rows.subarray(j * layout.length, (j + 1) * layout.length)),
      ),
    }
  }
  const renderer = new T.WebGLRenderer({
    canvas: node,
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
  })
  const camera = new T.PerspectiveCamera(30, 1, 0.005, 50),
    scene = new T.Scene()
  const controls = orbit ? new OrbitControls(camera, node) : null
  let item,
    model,
    span,
    frame,
    updating = false
  if (controls) {
    controls.enablePan = false
    controls.minDistance = 0.21
    controls.maxDistance = 5
    controls.maxPolarAngle = Math.PI * 0.495
    controls.addEventListener('change', draw)
  }
  function draw() {
    if (item && !updating) {
      apply()
      renderer.render(scene, camera)
      if (controls) {
        const distance = camera.position.distanceTo(controls.target)
        scaleGuide(
          node.parentElement,
          (2 * distance * camera.aspect) / camera.projectionMatrix.elements[5],
          'm',
          { focus: true },
        )
      }
    }
  }
  function set(p, seed, n, t) {
    updating = true
    const last = item
    if (source && source !== last) source.dispose()
    if (coarse && coarse !== last) coarse.dispose()
    coarse = null
    params = p
    seedValue = seed
    if (last) scene.remove(last.mesh)
    const preserve = orbit && span === p.span
    span = p.span
    model = field(p, seed, n)
    item = source = surface(p, n, true)
    scene.add(item.mesh)
    tick(t)
    if (!preserve) reset()
    const size = orbit ? node.parentElement : node
    const scale = orbit ? Math.min(devicePixelRatio, 1.6) : 1
    updating = false
    resize(orbit ? size.clientWidth * scale : 300, orbit ? size.clientHeight * scale : 200)
    // Keep the shader program alive until the next material has acquired it.
    last?.dispose()
    return frame
  }
  function tick(t) {
    frame = model.frame(t)
    fit = null
    shown = null
    clock = t
    draw()
    return frame
  }
  function reset() {
    camera.position.set(0.93, 0.86, 1.47).multiplyScalar(span || 1)
    camera.lookAt(0, 0, 0)
    if (controls) {
      controls.minDistance = 0.2 * span
      controls.maxDistance = 5 * span
      controls.target.set(0, 0, 0)
      controls.update()
    }
    draw()
  }
  function resize(w, h) {
    const scale = Math.max(1, (1.48 * h) / w)
    camera.fov = (2 * Math.atan(Math.tan(Math.PI / 12) * scale) * 180) / Math.PI
    camera.aspect = w / h
    camera.near = 0.003 * span
    camera.far = 20 * span
    camera.updateProjectionMatrix()
    renderer.setSize(w, h, false)
    draw()
  }
  function close() {
    camera.position.set(0.12, 0.115, 0.21).multiplyScalar(span)
    controls.update()
    draw()
  }
  return { canvas: node, set, tick, resize, reset, close, configure, snapshot, info: () => model.info }
}
export function exportMesh(recipe) {
  const { base: p, seed, time } = recipe
  const item = surface(p, 256, false)
  item.update(field(p, seed, 256).frame(time))
  item.mesh.userData = { recipe, units: 'm', axes: 'Y up' }
  return new GLTFExporter().parseAsync(item.mesh, { binary: true }).finally(() => item.dispose())
}
