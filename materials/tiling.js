// World X/Z in metres, Y up. The material images have a top-left origin.
// Rotate each patch about its lattice point. All five maps share the
// transform. Inverse rotation brings tangent normals back to world axes.
function offset(i, j, seed) {
  let h = (Math.imul(i, 1597334677) + Math.imul(j, 3812015801)) ^ seed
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
  // Break up regular rows of patch boundaries without stretching the
  // individual pieces. Only blend weights depend on the bent lattice.
  const a = (u - v * 0.57735026919) * 1.35 + 0.31 * Math.sin(2.17 * v + 0.51 * u),
    b = v * 1.55884572681 + 0.27 * Math.sin(1.43 * u - 0.84 * v)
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
    const angle = (dx * 7 - Math.floor(dx * 7) - 0.5) * 1.72
    const c = Math.cos(angle),
      s = Math.sin(angle)
    const px = u - (i + j * 0.5) / 1.35,
      pz = v - j / 1.55884572681
    return { u: dx + c * px - s * pz, v: dz + s * px + c * pz, weight: w ** 4 / total }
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
  uint h=(uint(ij.x)*1597334677u+uint(ij.y)*3812015801u)^groundSeed;
  h=(h^(h>>16u))*0x7feb352du;
  h=(h^(h>>15u))*0x846ca68bu;
  h^=h>>16u;
  return vec2(h&65535u,h>>16u)/65536.;
}
// xy are UVs, zw are cosine and sine in the texture's Y-up frame.
vec4 tap(vec2 p,ivec2 ij){
  vec2 d=patchOffset(ij);
  float a=(fract(d.x*7.)-.5)*1.72;
  vec2 rot=vec2(cos(a),sin(a));
  vec2 center=vec2((float(ij.x)+.5*float(ij.y))/1.35,float(ij.y)/1.55884572681);
  vec2 uv=d+mat2(rot, -rot.y,rot.x)*(p-center);
  return vec4(uv.x,1.-uv.y,rot.x,-rot.y);
}
struct Patches {vec4 a;vec4 b;vec4 c;vec3 w;};
Patches patches(vec2 p){
  vec2 g=vec2((p.x-p.y*.57735026919)*1.35,p.y*1.55884572681);
  g+=vec2(.31,.27)*sin(vec2(2.17*p.y+.51*p.x,1.43*p.x-.84*p.y));
  ivec2 ij=ivec2(floor(g));
  vec2 q=fract(g);
  bool lower=q.x+q.y<=1.;
  vec3 w=lower?vec3(1.-q.x-q.y,q):vec3(q.x+q.y-1.,1.-q.y,1.-q.x);
  w*=w;
  w*=w;
  return Patches(
    tap(p,ij+(lower?ivec2(0):ivec2(1))),
    tap(p,ij+ivec2(1,0)),
    tap(p,ij+ivec2(0,1)),
    w/dot(w,vec3(1.)));
}
`
const fragment = `
vec4 sampleTap(sampler2D tex, vec4 t, vec2 dx, vec2 dy, bool normals){
  mat2 rotation=mat2(t.zw,-t.w,t.z);
  vec4 pixel=textureGrad(tex,t.xy,rotation*dx,rotation*dy);
  if(normals) pixel.xy=(pixel.xy-.5)*rotation+.5;
  return pixel;
}
vec4 blended(sampler2D tex,vec2 uv,bool normals){
  if(!useWorld)return texture2D(tex,uv);
  vec2 p=groundXZ/tileMeters;
  vec2 px=dFdx(p)*vec2(1.,-1.),py=dFdy(p)*vec2(1.,-1.);
  Patches h=patches(p);
  return sampleTap(tex,h.a,px,py,normals)*h.w.x+
         sampleTap(tex,h.b,px,py,normals)*h.w.y+
         sampleTap(tex,h.c,px,py,normals)*h.w.z;
}
vec4 groundSample(sampler2D tex,vec2 uv){return blended(tex,uv,false);}
vec4 groundNormal(sampler2D tex,vec2 uv){return blended(tex,uv,true);}
// Low-frequency, nonperiodic variation over many tiles.
uniform int octaveCount;
uniform float persistence, lacunarity, variationStrength;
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
  return texture2D(tex,h.a.xy)*h.w.x+texture2D(tex,h.b.xy)*h.w.y+texture2D(tex,h.c.xy)*h.w.z;
}
`

export function worldTiling(material, chunks) {
  const uniforms = {
    octaveCount: { value: 0 },
    persistence: { value: 0 },
    lacunarity: { value: 2 },
    variationStrength: { value: 0 },
    groundSeed: { value: 0 },
    tileMeters: { value: 1 },
    useWorld: { value: true },
  }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    const patch = (source, key, extra = '') =>
      source.replace(
        '#include <' + key + '>',
        chunks[key].replaceAll(
          'texture2D(',
          key === 'normal_fragment_maps' ? 'groundNormal(' : 'groundSample(',
        ) + extra,
      )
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
      float amp=1.,sum=0.,total=0.;
      p*=.27;
      float footprint=max(length(dFdx(p)),length(dFdy(p)));
      for(int i=0;i<7;i++){
        if(i>=octaveCount)break;
        sum+=amp*drift(p)*(1.-smoothstep(.25,.5,footprint));
        total+=amp;
        amp*=persistence;
        footprint*=lacunarity;
        p=lacunarity*mat2(.8,.6,-.6,.8)*p+vec2(17.,-31.);
      }
      diffuseColor.rgb*=1.+1.65*variationStrength*sum/max(1.,total);
    }
  `,
    )
    for (const part of ['roughnessmap_fragment', 'normal_fragment_maps', 'aomap_fragment'])
      fs = patch(fs, part)
    shader.fragmentShader = fs
  }
  return (seed, meters, enabled, settings) => {
    if (settings) {
      uniforms.octaveCount.value = settings.octaves
      uniforms.persistence.value = settings.persistence / 100
      uniforms.lacunarity.value = settings.lacunarity
      uniforms.variationStrength.value = settings.strength / 100
    }
    uniforms.groundSeed.value = seed >>> 0
    uniforms.tileMeters.value = meters
    uniforms.useWorld.value = enabled
  }
}
