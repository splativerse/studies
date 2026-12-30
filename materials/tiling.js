// World X/Z in metres, Y up. The material images have a top-left origin.
// At a triangular lattice vertex we translate the *whole* stack of maps.
// Translation keeps tangent directions intact, including lava flow lines.
function offset(i, j, seed) {
  let h = Math.imul(i, 1597334677) ^ Math.imul(j, 3812015801) ^ seed
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d)
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b)
  h ^= h >>> 16
  return [(h & 65535) / 65536, (h >>> 16) / 65536]
}

// CPU twin of the shader. Return all taps so consumers can reconstruct
// the blend. The strongest tap supplies the local ecological classification.
export function patchSamples(x, z, meters, seed, world = true) {
  const u = x / meters,
    v = z / meters
  if (!world) return [{ u: u + 0.5, v: v + 0.5, weight: 1 }]
  const a = (u - v * 0.57735026919) * 1.35,
    b = v * 1.55884572681
  const i = Math.floor(a),
    j = Math.floor(b),
    s = a - i,
    t = b - j
  const lower = s + t <= 1
  const samples = lower
    ? [
        [i, j, 1 - s - t],
        [i + 1, j, s],
        [i, j + 1, t],
      ]
    : [
        [i + 1, j + 1, s + t - 1],
        [i + 1, j, 1 - t],
        [i, j + 1, 1 - s],
      ]
  const total = samples.reduce((sum, p) => sum + p[2] ** 4, 0)
  return samples.map(([i, j, w]) => {
    const [dx, dz] = offset(i, j, seed)
    return { u: u + 0.5 + dx, v: v + 0.5 + dz, weight: w ** 4 / total }
  })
}

// Vertex displacement and all fragment channels use the same indices.
// Explicit gradients prevent the random offsets from corrupting mip selection.
const common = `
uniform highp uint groundSeed;
uniform float tileMeters;
uniform bool useWorld;
varying vec2 groundXZ;
vec2 patchOffset(ivec2 ij){
  uint h=(uint(ij.x)*1597334677u)^(uint(ij.y)*3812015801u)^groundSeed;
  h=(h^(h>>16u))*0x7feb352du;
  h=(h^(h>>15u))*0x846ca68bu;
  h^=h>>16u;
  return vec2(h&65535u,h>>16u)/65536.;
}
struct Patches {vec2 a;vec2 b;vec2 c;vec3 w;};
Patches patches(vec2 p){
  vec2 g=vec2((p.x-p.y*.57735026919)*1.35,p.y*1.55884572681);
  ivec2 ij=ivec2(floor(g));
  vec2 q=fract(g);
  bool lower=q.x+q.y<=1.;
  vec3 w=lower?vec3(1.-q.x-q.y,q):vec3(q.x+q.y-1.,1.-q.y,1.-q.x);
  w*=w;
  w*=w;
  vec2 flip=vec2(1.,-1.);
  return Patches(
    flip*patchOffset(ij+(lower?ivec2(0):ivec2(1))),
    flip*patchOffset(ij+ivec2(1,0)),
    flip*patchOffset(ij+ivec2(0,1)),
    w/dot(w,vec3(1.)));
}
`
const fragment = `
vec4 groundSample(sampler2D tex,vec2 uv){
  if(!useWorld)return texture2D(tex,uv);
  vec2 px=dFdx(uv),py=dFdy(uv);
  Patches h=patches(groundXZ/tileMeters);
  return textureGrad(tex,uv+h.a,px,py)*h.w.x+
         textureGrad(tex,uv+h.b,px,py)*h.w.y+
         textureGrad(tex,uv+h.c,px,py)*h.w.z;
}
// Low-frequency, nonperiodic albedo variation over many tiles.
float drift(vec2 xy){
  ivec2 i=ivec2(floor(xy));
  vec2 t=smoothstep(vec2(0.),vec2(1.),fract(xy));
  return mix(mix(patchOffset(i).y,patchOffset(i+ivec2(1,0)).y,t.x),
             mix(patchOffset(i+ivec2(0,1)).y,patchOffset(i+ivec2(1)).y,t.x),t.y)-.5;
}
`
const vertex = `
vec4 groundSample(sampler2D tex,vec2 uv){
  if(!useWorld)return texture2D(tex,uv);
  Patches h=patches(groundXZ/tileMeters);
  return texture2D(tex,uv+h.a)*h.w.x+texture2D(tex,uv+h.b)*h.w.y+texture2D(tex,uv+h.c)*h.w.z;
}
`

export function worldTiling(material, chunks) {
  const uniforms = { groundSeed: { value: 0 }, tileMeters: { value: 1 }, useWorld: { value: true } }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    const patch = (source, key, extra = '') =>
      source.replace('#include <' + key + '>', chunks[key].replaceAll('texture2D(', 'groundSample(') + extra)
    shader.vertexShader =
      common +
      vertex +
      patch(shader.vertexShader, 'displacementmap_vertex').replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ngroundXZ=(modelMatrix*vec4(position,1.)).xz;',
      )
    let fs = common + fragment + shader.fragmentShader
    fs = patch(
      fs,
      'map_fragment',
      `
    if(useWorld){
      vec2 p=groundXZ/tileMeters;
      diffuseColor.rgb*=1.+.41*drift(p*.27)+.18*drift(p*.83);
    }
  `,
    )
    for (const part of ['roughnessmap_fragment', 'normal_fragment_maps', 'aomap_fragment'])
      fs = patch(fs, part)
    shader.fragmentShader = fs
  }
  return (seed, meters, enabled) => {
    uniforms.groundSeed.value = seed >>> 0
    uniforms.tileMeters.value = meters
    uniforms.useWorld.value = enabled
  }
}
