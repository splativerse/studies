#version 460
#extension GL_GOOGLE_include_directive : require
#define ACCESS readonly
#include "common.glsl"

layout(location = 0) out vec3 position;
layout(location = 1) out vec3 color;
layout(location = 2) out vec3 shadeUV;
layout(location = 3) out float margin;
layout(location = 4) out vec3 smoothNormal;
const ivec2 grid[6] = ivec2[](ivec2(0, 0), ivec2(1, 0), ivec2(0, 1), ivec2(0, 1), ivec2(1, 0), ivec2(1, 1));
const int diamond[6] = int[](0, 1, 2, 0, 2, 3);
int vertex = gl_VertexIndex;
ivec2 corner = grid[gl_VertexIndex % 6];
void cylinder(Record r, int sides) {
    vec3 d = unit(r.b.xyz - r.a.xyz);
    if (r.d.x != 0.)
        d = octDecode(corner.y == 0 ? r.d.xy : r.d.zw);
    int k = (vertex / 6 + corner.x) % sides;
    vec3 n = rotate(across(d), d, k * TAU / sides);
    vec4 center = corner.y == 0 ? r.a : r.b;
    float rib = r.c.w * (k % 2 == 0 ? .12 : -.12);
    position = center.xyz + n * center.w * (1. + rib);
    smoothNormal = unit(n * length(r.b.xyz - r.a.xyz) + d * (r.a.w - r.b.w));
    color = r.c.xyz * (.94 + rib + .12 * corner.y);
}
void bladePoint(Record r) {
    int style = int(round(r.d.w * .1));
    float twist = r.d.w - style * 10.;
    float t = (vertex / 12 + corner.y) / 8., u = float((vertex / 6) % 2 + corner.x - 1);
    float sub = sat((p.world.y - 75.) / 25.);
    vec3 dir = r.b.xyz;
    float profile = style == 1 ? .41 : style == 2 ? .48 : .72;
    float w = r.b.w * pow(max(0., sin(PI * t)), profile) * (1. - (style == 1 ? .67 : .33) * t);
    position = r.a.xyz + dir * t * r.a.w;
    if (style == 3) {
        w = r.a.w * (.04 + .44 * pow(max(0., sin(PI * pow(t, 1.5))), .55));
        position +=
            r.c.xyz * u * w + cross(r.c.xyz, dir) * ((.19 * t + .3 * t * t) * r.a.w + .29 * w * u * u);
        color = r.d.xyz * (.39 + .96 * t);
        return;
    }
    position.y -= r.c.w * t * t * r.a.w;
    position.x += sub * r.a.w * .09 * sin(t * 5.) * t;
    float angle = twist * t * (.49 + 2. * sub) + (style == 2 ? .39 * sin(t * 16.) : 0.);
    vec3 lateral = rotate(r.c.xyz, dir, angle);
    position += w * (u * lateral + cross(lateral, dir) * abs(u) * (.24 + .12 * sin(t * 8.)));
    position.y = max(0., position.y);
    color = r.d.xyz * (.67 + .53 * t + (u == 0. ? .22 : 0.));
}
void ribbon(vec3 a, vec3 b, float w, float tip) {
    vec3 side = across(unit(b - a));
    position = (corner.y == 0 ? a : b) + side * (corner.y == 0 ? w : tip) * (corner.x * 2. - 1.);
    color *= .66 + .19 * corner.x + .14 * corner.y;
}
void spray(Record r) {
    uint kind = uint(r.c.w);
    uvec2 n = p.counts[kind].xy;
    bool needle = p.profiles[kind].w == 1.;
    int tile = vertex / 6 - 1, stride = 1 + int(n.y) * (needle ? 2 : 1);
    float twig = r.b.w;
    color = r.d.xyz;
    if (tile < 0)
        ribbon(vec3(0), Y * twig, .011 * twig, .002 * twig);
    else if (tile >= stride * int(n.x)) {
        position = r.a.xyz;
        return;
    } else {
        int j = tile / stride, k = tile % stride - 1;
        uint s = (p.options.x ^ 0xb7c31u) + uint(j) * (2u + n.y * 4u) * 0x6d2b79f5u;
        float t = (j + .4) / n.x;
        vec3 center = Y * (t * twig), d = unit(radial(j * GOLD + .39 * rnd(s)) + Y * (.29 + .9 * t));
        float arm = twig * (.43 - .25 * t) * (.8 + .4 * rnd(s));
        vec3 end = center + d * arm;
        if (k < 0) {
            float w = (needle ? .031 : .005) * twig;
            ribbon(center, end, w, .21 * w);
        } else {
            int leafID = needle ? k / 2 : k;
            s += uint(leafID) * 4u * 0x6d2b79f5u;
            vec3 o = p.profiles[kind].w == 2. ? end : mix(center, end, float(leafID + 1) / n.y);
            vec3 dir = unit(rotate(across(d), d, leafID * GOLD) + d * (.22 + .74 * rnd(s)));
            vec3 side = rotate(across(dir), dir, (rnd(s) - .5) * 1.4);
            float len = r.a.w * (.94 + .12 * rnd(s));
            if (needle && k % 2 == 0)
                ribbon(o, o + dir * arm * .42, .012 * twig, .001 * twig);
            else {
                if (needle)
                    o += dir * arm * .42;
                float w = len * p.profiles[kind].y * .5;
                int v = diamond[vertex % 6];
                position = o + (v == 0   ? vec3(0)
                                : v == 2 ? dir * len
                                         : dir * (len * .43) + side * (v == 1 ? w : -w));
                color *= (.76 + .48 * rnd(s)) * (v == 0 ? .69 : v == 2 ? 1.2 : v == 1 ? 1. : .88);
            }
        }
    }
    position = r.a.xyz + mat3(r.c.xyz, r.b.xyz, unit(cross(r.c.xyz, r.b.xyz))) * position;
}
void fan(Record r) {
    int segment = vertex / 18;
    const int indices[18] = int[](0, 1, 3, 0, 3, 2, 1, 4, 3, 3, 5, 2, 4, 6, 3, 3, 6, 5);
    const float dx[7] = float[](0., 0., 1., .5, .11, .89, .5);
    int k = indices[vertex % 18];
    float i = segment + dx[k], phase = r.c.w, len = r.a.w, age = r.b.w;
    bool dry = r.d.w == 1., fallen = r.d.w == 2., rib = k == 3 || k == 6;
    float t = k == 0   ? 0.
              : k <= 2 ? .59 + .079 * sin(i * 1.8 + phase) + .062 * sin(.6 * i + phase)
              : k == 3 ? .55
              : k == 6 ? .935 + .065 * sin(segment * 17. + phase)
                       : .83;
    float open = dry ? .44 : min(1., .24 + age * 5.);
    float drop = fallen ? 0. : dry ? .47 : .12 + .38 * age + .07 * sin(phase);
    float u = i / 21. - 1., a = u * 1.65, size = len * t * (1. - .06 * u * u);
    float lateral = sin(a) * size * open * (dry ? 1. - .47 * t : 1.);
    float along = cos(a) * size + (1. - open) * size * .64 + (dry ? .25 * size : 0.);
    float fold = (.15 * u * u * t + (rib ? .042 : 0.) * sin(t * PI) - .095 * t * t) * len;
    position = r.a.xyz + r.b.xyz * along + r.c.xyz * lateral + cross(r.c.xyz, r.b.xyz) * (fallen ? 0. : fold);
    position.y -= len * drop * sq(max(0., (t - .44) / .56)) * (.78 + .22 * sin(i * 1.73 + phase));
    if (fallen)
        position.y = max(0., position.y);
    color = r.d.xyz * (rib ? 1.12 : .78) * (.66 + .47 * t);
}
void main() {
    uint kind = pass.step % KINDS, founder = pass.step / KINDS;
    uint copies = h.copies[founder].x;
    Record r = records[recordBase(pass.step) + gl_InstanceIndex / copies];
    margin = 1.;
    smoothNormal = vec3(0);
    if (kind == TUBE || kind == RIB)
        cylinder(r, kind == RIB ? 24 : 8);
    else if (kind == BLADE)
        bladePoint(r);
    else if (kind == SPRAY)
        spray(r);
    else if (kind == FAN)
        fan(r);
    else {
        vec4 v = corner.y == 0 ? (corner.x == 0 ? r.a : r.b) : (corner.x == 0 ? r.c : r.d);
        vec4 c = unpackUnorm4x8(floatBitsToUint(v.w));
        position = v.xyz;
        color = c.rgb * c.rgb;
        margin = c.w - .245;
    }
    if (share() && founder < FOUNDERS) {
        vec4 site = poses[founder * POSES + gl_InstanceIndex % copies];
        position = place(position, site);
        smoothNormal = rotate(smoothNormal, Y, site.z);
    }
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
