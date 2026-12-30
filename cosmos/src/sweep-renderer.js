import { size, pieces, stencils } from './bezier.js'
import { stride } from '../../atlas/field.js'

// One instance per curved primitive. The vertex stream is a small,
// reusable integration stencil. There is no per-frame CPU tessellation.
const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec4 basis;
layout(location=1) in vec4 slope;
layout(location=2) in vec2 measure;
layout(location=3) in float sigma;
layout(location=4) in vec3 p0;
layout(location=5) in vec3 p1;
layout(location=6) in vec3 p2;
layout(location=7) in vec3 p3;
layout(location=8) in vec4 material;
layout(location=9) in float kind;
layout(location=10) in float gradient;
uniform vec3 u,v;
uniform vec2 viewport;
uniform float scale,exposure,slice,dust;
uniform highp int mode;
out vec2 xy;
out vec3 radiance;
out float extinction;
void main(){
 int k=gl_VertexID%6;
 xy=3.3*vec2(k==1||k==4||k==5?1.:-1.,k==2||k==3||k==5?1.:-1.);
 mat4x3 points=mat4x3(p0,p1,p2,p3);
 vec3 center=points*basis,axis=points*slope;
 float width=sigma*sigma+.38/(scale*scale);
 float x=dot(u,axis),y=dot(v,axis);
 float a=sqrt(width+x*x),b=x*y/a,c=sqrt(width*(1.+y*y/(a*a)));
 vec2 pos=vec2(dot(center,u),dot(center,v))+vec2(a*xy.x,b*xy.x+c*xy.y);
 gl_Position=vec4(pos*scale*2./viewport,0.,1.);
 if(slice<1.99&&abs(dot(center,cross(u,v)))>slice) gl_Position=vec4(2.,2.,0.,1.);
 bool absorbing=kind==3.&&mode==0&&dust>=0.;
 vec3 tint=material.yzw;
 if(mode==1)tint=vec3(.43,.78,1.);
 if(mode==2)tint=kind==0.?vec3(.2,.7,.94):vec3(1.,.55,.18);
 float gain=material.x*measure.x*(1.+gradient*measure.y)/(6.2831853*a*c);
 radiance=absorbing?vec3(0.):tint*exposure*gain;
 extinction=absorbing?dust*gain:0.;
}`
export function sweepRenderer(gl, program, fragment) {
  const shader = program(vertex, fragment)
  const loc = Object.fromEntries(
    ['u', 'v', 'viewport', 'scale', 'exposure', 'slice', 'dust', 'mode'].map((key) => [
      key,
      gl.getUniformLocation(shader, key),
    ]),
  )
  function bucket(stencil) {
    const vao = gl.createVertexArray(),
      buffer = gl.createBuffer()
    gl.bindVertexArray(vao)
    function attributes(first, widths, divisor) {
      const step = widths.reduce((a, b) => a + b) * 4
      let offset = 0
      widths.forEach((n, k) => {
        gl.enableVertexAttribArray(first + k)
        gl.vertexAttribPointer(first + k, n, gl.FLOAT, false, step, offset)
        gl.vertexAttribDivisor(first + k, divisor)
        offset += 4 * n
      })
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    const data = stencil.flatMap(({ center, axis, weight, u }) =>
      Array(6)
        .fill([...center, ...axis, weight, u])
        .flat(),
    )
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW)
    attributes(0, [4, 4, 2], 0)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    attributes(3, [1, 3, 3, 3, 3, 4, 1, 1], 1)
    return { vao, buffer, vertices: stencil.length * 6, n: 0 }
  }
  const groups = stencils.map(bucket)
  const step = size + 6
  return {
    prepare(field) {
      const { rows, sweeps } = field
      for (const g of groups) g.n = 0
      if (!sweeps) return rows
      const total = sweeps.length / size
      const ordinary = new Float32Array(rows.length)
      for (const g of groups)
        if (!g.data || g.data.length < total * step) g.data = new Float32Array(total * step)
      let out = 0
      for (let i = 0, j = 0; i < rows.length; i += stride, j += size) {
        if (!sweeps[j]) {
          ordinary.set(rows.subarray(i, i + stride), out)
          out += stride
        } else {
          const n = pieces(sweeps, j),
            g = groups[n === 3 ? 0 : n === 6 ? 1 : 2],
            offset = g.n++ * step
          g.data.set(sweeps.subarray(j, j + size), offset)
          g.data.set(rows.subarray(i + 9, i + 14), offset + size)
          g.data[offset + size + 5] = field.links?.[(j / size) * 4 + 1] ?? 0
        }
      }
      for (const g of groups)
        if (g.n) {
          gl.bindBuffer(gl.ARRAY_BUFFER, g.buffer)
          gl.bufferData(gl.ARRAY_BUFFER, g.data.subarray(0, g.n * step), gl.DYNAMIC_DRAW)
        }
      return ordinary.subarray(0, out)
    },
    draw(p, w, h, ca, sa, cb, sb) {
      if (!groups.some((g) => g.n)) return
      gl.useProgram(shader)
      gl.uniform3f(loc.u, ca, 0, sa)
      gl.uniform3f(loc.v, sa * sb, cb, -ca * sb)
      gl.uniform2f(loc.viewport, w, h)
      gl.uniform1f(loc.scale, Math.min(w, h) * 0.49 * p.zoom)
      gl.uniform1f(loc.exposure, p.exposure)
      gl.uniform1f(loc.slice, p.slice)
      gl.uniform1f(loc.dust, p.layer === 'dust' ? -1 : (p.dust ?? 1))
      gl.uniform1i(loc.mode, p.mode)
      for (const g of groups)
        if (g.n) {
          gl.bindVertexArray(g.vao)
          gl.drawArraysInstanced(gl.TRIANGLES, 0, g.vertices, g.n)
        }
    },
  }
}
