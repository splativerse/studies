import { foreground } from './foreground.js'
import { backdrop } from './software.js'
import { stride } from './field.js'
// Cholesky factor of the projected covariance maps a unit disc to its ellipse.
const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 center;
layout(location=1) in vec3 c0;
layout(location=2) in vec3 c1;
layout(location=3) in vec4 material;
layout(location=4) in float kind;
layout(location=5) in vec4 flux;
layout(location=6) in vec4 depth;
uniform vec3 u,v,light[4];
uniform vec2 viewport;
uniform float scale,power,opacity,exposure,slice;
uniform int solo;
uniform highp int mode;
out vec2 xy;
out vec3 radiance;
out float extinction;
uniform float dust;
${foreground}
void main(){
 vec2 local=vec2((gl_VertexID&1)==0?-1.:1.,gl_VertexID<2?-1.:1.);
 xy=local*3.3;
 mat3 C=mat3(c0,vec3(c0.y,c1.xy),vec3(c0.z,c1.yz));
 float floorVar=0.38/(scale*scale);
 float a=sqrt(dot(u,C*u)+floorVar);
 float b=dot(v,C*u)/a;
 float c=sqrt(max(floorVar,dot(v,C*v)+floorVar-b*b));
 vec2 center2=vec2(dot(center,u),dot(center,v));
 gl_Position=vec4((center2+vec2(a*xy.x,b*xy.x+c*xy.y))*scale*2./viewport,0.,1.);
 if(slice<1.99 && abs(dot(center,cross(u,v)))>slice)gl_Position=vec4(2.,2.,0.,1.);
 vec3 tint=material.yzw*visibility(center,kind);
 if(kind==0. && light[0].x>0.){
    vec3 incoming=vec3(.085);
    for(int i=0;i<4;i++)if(solo==0||solo==i+1)incoming+=light[i]*power*flux[i]*exp(-opacity*depth[i]);
    tint*=incoming;
 }
 if(kind==2.)tint*=((solo==0||gl_InstanceID/3+1==solo)?power:0.);
 if(mode==1)tint=kind==2.?vec3(0.):vec3(.43,.78,1.);
 if(mode==2)tint=kind==0.?vec3(.2,.7,.94):vec3(1.,.55,.18);
 extinction=kind==3. && mode==0 && dust>=0.?dust*material.x/(6.2831853*a*c):0.;
 if(kind==3. && mode==0 && dust>=0.)tint=vec3(0.);
 radiance=tint*material.x*exposure/(6.2831853*a*c);
}`
const fragment = `#version 300 es
precision highp float;
in vec2 xy;
in vec3 radiance;
in float extinction;
uniform highp int mode;
out vec4 rgba;
void main(){
 float r=dot(xy,xy);
 if(r>10.89)discard;
 if(mode==2){if(abs(r-4.)>.42)discard;rgba=vec4(min(radiance+.065,vec3(.3)),0.);}
 else rgba=vec4(radiance,extinction*.125)*exp(-.5*r);
}`
const screen = `#version 300 es
out vec2 uv;
void main(){
 uv=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);
 gl_Position=vec4(uv*2.-1.,0.,1.);
}`
const tone = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D field;
uniform bool dark,mono;
uniform sampler2D sky;
uniform vec2 extent;
uniform float backlight;
out vec4 rgba;
void main(){
 vec4 sum=texture(field,uv);
 vec3 x=sum.rgb;
 if(sum.a>0.){
    vec3 tau=max(vec3(.0002),sum.a*8.*(mono?vec3(1.):vec3(.55,1.,1.6)));
    x*=(1.-exp(-tau))/tau;
 }
 vec3 bg=vec3(.018,.029,.056);
 vec3 rgb=pow(1.-exp(-max(x,vec3(0.))),vec3(.65));
 if(dark)rgb=texture(sky,vec2(.5)+(uv-.5)*extent).rgb*backlight*exp(-3.*x);
 rgba=vec4(bg+rgb,1.);
}`
export function renderer(canvas, extension) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: false })
  if (!gl) throw Error('This view needs WebGL 2. Enable hardware acceleration or use a WebGL 2 browser.')
  function program(v, f) {
    const p = gl.createProgram()
    for (const [type, src] of [
      [gl.VERTEX_SHADER, v],
      [gl.FRAGMENT_SHADER, f],
    ]) {
      const s = gl.createShader(type)
      gl.shaderSource(s, src)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s))
      gl.attachShader(p, s)
    }
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p))
    return p
  }
  const main = program(vertex, fragment),
    display = program(screen, tone)
  const loc = (k) => gl.getUniformLocation(main, k)
  const ids = Object.fromEntries(
    [
      'u',
      'v',
      'viewport',
      'scale',
      'bodyRadius',
      'power',
      'opacity',
      'exposure',
      'slice',
      'mode',
      'solo',
      'dust',
      'light[0]',
    ].map((k) => [k, loc(k)]),
  )
  const dark = gl.getUniformLocation(display, 'dark'),
    mono = gl.getUniformLocation(display, 'mono')
  const sky = gl.createTexture()
  const sampler = gl.getUniformLocation(display, 'sky'),
    extent = gl.getUniformLocation(display, 'extent'),
    backlight = gl.getUniformLocation(display, 'backlight')
  gl.activeTexture(gl.TEXTURE1)
  gl.bindTexture(gl.TEXTURE_2D, sky)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
  gl.activeTexture(gl.TEXTURE0)
  const floating = !!gl.getExtension('EXT_color_buffer_float')
  const tex = gl.createTexture(),
    frame = gl.createFramebuffer()
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
  const vao = gl.createVertexArray(),
    buf = gl.createBuffer()
  gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  let offset = 0
  ;[3, 3, 3, 4, 1, 4, 4].forEach((n, i) => {
    gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, offset * 4)
    gl.vertexAttribDivisor(i, 1)
    offset += n
  })
  const extra = extension?.(gl, program, fragment)
  let rowCount = 0
  let last = null,
    W = 0,
    H = 0
  const colors = new Float32Array(12)
  return (field, p, resolution = 1) => {
    const dpr = Math.min(1.5, devicePixelRatio, 1250 / canvas.clientWidth) * resolution
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr)),
      h = Math.max(1, Math.round(canvas.clientHeight * dpr))
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
    if (W !== w || H !== h) {
      canvas.width = W = w
      canvas.height = H = h
      gl.viewport(0, 0, w, h)
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        floating ? gl.RGBA16F : gl.RGBA8,
        w,
        h,
        0,
        gl.RGBA,
        floating ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE,
        null,
      )
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
        throw Error('Could not allocate the splat buffer.')
    }
    gl.bindVertexArray(vao)
    if (last !== field) {
      const rows = extra?.prepare(field) ?? field.rows
      rowCount = rows.length / stride
      gl.bindBuffer(gl.ARRAY_BUFFER, buf)
      gl.bufferData(gl.ARRAY_BUFFER, rows, gl.STATIC_DRAW)
      if (field.background) {
        const bg = backdrop(field)
        gl.activeTexture(gl.TEXTURE1)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, bg.width, bg.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, bg.data)
        gl.activeTexture(gl.TEXTURE0)
      }
      last = field
      colors.fill(0)
      field.lights.forEach((l, i) => colors.set(l.color, i * 3))
    }
    const a = p.yaw,
      b = p.pitch
    const ca = Math.cos(a),
      sa = Math.sin(a),
      cb = Math.cos(b),
      sb = Math.sin(b)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE)
    gl.useProgram(main)
    gl.uniform3f(ids.u, ca, 0, sa)
    gl.uniform3f(ids.v, sa * sb, cb, -ca * sb)
    gl.uniform2f(ids.viewport, w, h)
    gl.uniform1f(ids.scale, Math.min(w, h) * 0.49 * p.zoom)
    gl.uniform1f(ids.bodyRadius, p.bodyRadius ?? 0)
    gl.uniform1f(ids.power, p.power)
    gl.uniform1f(ids.opacity, p.opacity)
    gl.uniform3fv(ids['light[0]'], colors)
    gl.uniform1f(ids.exposure, p.exposure)
    gl.uniform1f(ids.slice, p.slice)
    gl.uniform1f(ids.dust, p.layer === 'dust' ? -1 : (p.dust ?? 1))
    gl.uniform1i(ids.mode, p.mode)
    gl.uniform1i(ids.solo, p.solo)
    if (rowCount) gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, rowCount)
    extra?.draw(p, w, h, ca, sa, cb, sb, colors)
    gl.disable(gl.BLEND)
    gl.bindVertexArray(null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.useProgram(display)
    const side = Math.min(w, h) * 3 * p.zoom
    gl.uniform1i(sampler, 1)
    gl.uniform2f(extent, w / side, -h / side)
    gl.uniform1f(backlight, p.backlight)
    gl.uniform1i(mono, p.mono ? 1 : 0)
    gl.uniform1i(dark, p.dark && p.mode === 0 ? 1 : 0)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
}
