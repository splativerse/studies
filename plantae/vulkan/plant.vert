#version 460
#extension GL_GOOGLE_include_directive : require
#define ACCESS readonly
#include "common.glsl"

layout(location = 0) out vec3 position;
layout(location = 1) out vec3 color;
layout(location = 2) out vec3 shadeUV;
layout(location = 3) out float margin;
layout(location = 4) out vec3 smoothNormal;
#include "geometry.glsl"
void main() {
    uint kind = pass.step % KINDS, founder = pass.step / KINDS;
    uint copies = h.copies[founder].x;
    Record r = records[recordBase(pass.step) + gl_InstanceIndex / copies];
    evaluatePlant(kind, r, gl_VertexIndex);
    placePlant(founder, gl_InstanceIndex % copies);
    vec3 lo = vec3(coord(h.bounds.x), coord(h.bounds.y), coord(h.depth.x));
    vec3 hi = vec3(coord(h.bounds.z), coord(h.bounds.w), coord(h.depth.y));
    vec3 delta = viewPoint(position) - .5 * (lo + hi);
    float span = max(.00001, max(hi.x - lo.x, hi.y - lo.y));
    float width = p.plot.w > 0. ? p.plot.w : 1.12 * span;
    float volume = max(span, hi.z - lo.z);
    vec3 light = unit(viewPoint(sun)), axis = across(light);
    vec3 q = vec3(dot(axis, delta), dot(cross(light, axis), delta), -dot(light, delta)) / (1.76 * volume);
    shadeUV = q + .5;
    if (p.run.y != 0)
        delta.xy = viewPoint(position).xy - uintBitsToFloat(p.run.zw);
    gl_Position = pass.pilot != 0 ? vec4(q.xy * 2., shadeUV.z, 1.)
                                  : vec4(delta.xy * vec2(2, -2) / width, .5 - delta.z / (2. * volume), 1.);
}
