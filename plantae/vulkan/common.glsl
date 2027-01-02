#ifndef ACCESS
#define ACCESS
#endif
#include "layout.h"
layout(std430, binding = 0) readonly buffer Recipe { Input p; };
layout(std430, binding = 1) ACCESS buffer State { Header h; };
layout(std430, binding = 2) ACCESS buffer Population { Plant plants[]; };
layout(std430, binding = 3) ACCESS buffer Work {
    uint mask[MASK_WORDS];
    uint links[FOUNDERS * BUDS];
    Job queue[];
};
#ifndef PLANTAE_EXPAND
layout(std430, binding = 4) ACCESS buffer Paths { vec4 path[]; };
#endif
layout(std430, binding = 5) ACCESS buffer Geometry { Record records[]; };
layout(push_constant) uniform Pass {
    uint step;
    uint pilot;
}
pass;

const float PI = 3.14159265, TAU = 6.28318531, GOLD = 2.39996323;
const vec3 Y = vec3(0, 1, 0), X = vec3(1, 0, 0);
const uint offsets[KINDS] = uint[](0, 620000, 680000, 1050000, 1210000, 1220000);
const uint limits[KINDS] = uint[](620000, 60000, 370000, 160000, 10000, 180000);
const vec3 sun = vec3(-0.54272, 0.76474, 0.34610);
float sat(float x) { return clamp(x, 0., 1.); }
float sq(float x) { return x * x; }
vec3 radial(float a) { return vec3(cos(a), 0, sin(a)); }
vec3 unit(vec3 v) { return dot(v, v) > 1e-24 ? normalize(v) : Y; }
vec3 across(vec3 v) { return unit(cross(v, abs(v.y) > .95 ? X : Y)); }
vec3 rotate(vec3 v, vec3 axis, float a) {
    return v * cos(a) + cross(axis, v) * sin(a) + axis * dot(axis, v) * (1. - cos(a));
}
// grow.js measures azimuth along the radial direction of the bend.
vec3 around(vec3 v, float a, float b) {
    vec3 side = unit(cross(v, abs(v.y) < .95 ? Y : X));
    return unit(v * cos(a) + rotate(side, v, b) * sin(a));
}
vec3 rgb(uint hex) {
    vec3 x = vec3((uvec3(hex) >> uvec3(16, 8, 0)) & 255u) / 255.;
    return mix(pow((x + .055) / 1.055, vec3(2.4)), x / 12.92, lessThan(x, vec3(.04045)));
}
// Match grow.js integer arithmetic. Keep child seeds as uint throughout.
uint draw(inout uint s) {
    s += 0x6d2b79f5u;
    uint t = (s ^ (s >> 15)) * (1u | s);
    t ^= t + (t ^ (t >> 7)) * (61u | t);
    return t ^ (t >> 14);
}
float rnd(inout uint s) { return min(float(draw(s)) * 2.3283064365386963e-10, .99999994); }
uint members() { return p.options.y == 0 ? 1u : 9u; }
bool mat() { return p.form.x == 4 || p.form.x == 5; }
float age() { return p.form.w; }
bool grass(Plant f) {
    return f.genes.z == 0 && p.tissue.x <= .25 && f.green.w <= .30 && f.green.w > 0 && p.tissue.z == 0 &&
           f.env.x < .2 && p.form.x < 4;
}
bool palm(uint profile) { return profile == 11 || profile == 18; }
vec3 viewPoint(vec3 pos) {
    vec2 a = radians(p.view.xy);
    vec3 right = vec3(cos(a.x), 0, -sin(a.x));
    vec3 eye = vec3(sin(a.x) * cos(a.y), sin(a.y), cos(a.x) * cos(a.y));
    return vec3(dot(right, pos), dot(cross(eye, right), pos), dot(eye, pos));
}
float coord(int i) { return intBitsToFloat(i ^ ((i >> 31) & 0x7fffffff)); }
int key(float x) {
    int i = floatBitsToInt(x);
    return i ^ ((i >> 31) & 0x7fffffff);
}
layout(std430, binding = 7) ACCESS buffer Placement { vec4 poses[]; };
bool share() { return members() > 1 && p.run.x == 0 && grass(plants[0]) && p.tissue.w == 0 && p.form.x <= 2; }
vec3 place(vec3 pos, vec4 site) { return rotate(pos, Y, site.z) + vec3(site.x, 0, site.y); }
uint recordBase(uint bin) {
    uint kind = bin % KINDS;
    return offsets[kind] + (bin / KINDS) * (limits[kind] / GROUPS);
}

// Encode a unit direction in two floats. Reserve zero for straight tubes.
vec2 octFold(vec2 v) { return (1. - abs(v.yx)) * mix(vec2(-1), vec2(1), greaterThanEqual(v, vec2(0))); }
vec2 octEncode(vec3 v) {
    vec2 q = v.xy / (abs(v.x) + abs(v.y) + abs(v.z));
    return (v.z < 0. ? octFold(q) : q) + 2.;
}
vec3 octDecode(vec2 encoded) {
    vec2 q = encoded - 2.;
    vec3 v = vec3(q, 1. - abs(q.x) - abs(q.y));
    if (v.z < 0.)
        v.xy = octFold(q);
    return unit(v);
}
