#version 460
#extension GL_GOOGLE_include_directive : require
#define ACCESS readonly
#include "common.glsl"
layout(binding = 6) uniform sampler2DShadow shadow;
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 color;
layout(location = 2) in vec3 shadeUV;
layout(location = 3) in float margin;
layout(location = 4) in vec3 smoothNormal;
layout(location = 0) out vec4 result;
void main() {
    vec3 n =
        unit(dot(smoothNormal, smoothNormal) > .01 ? smoothNormal : cross(dFdx(position), dFdy(position)));
    if (margin < 0.)
        discard;
    if (viewPoint(n).z < 0.)
        n = -n;
    float light = dot(n, sun);
    float shade = 0.;
    for (int i = -1; i <= 1; i++)
        for (int j = -1; j <= 1; j++)
            shade +=
                texture(shadow, shadeUV + vec3(vec2(i, j) / 2048., -.00033 - .0005 * (1. - abs(light)))) / 9.;
    float leaf =
        pass.step % KINDS == BLADE || pass.step % KINDS == FAN || pass.step % KINDS == SPRAY ? 1. : 0.;
    float fill = .38 + .16 * n.y + .27 * shade;
    vec3 keyLight = vec3(1.07, 1., .87) * shade * (max(light, 0.) + .47 * leaf * max(-light, 0.));
    vec3 rim = vec3(.79, .92, 1.) * .37 * max(0., dot(n, vec3(.4, .6, -.69)));
    vec3 c = color * (fill + keyLight + rim);
    result = vec4(c / (1. + .23 * c), 1.);
}
