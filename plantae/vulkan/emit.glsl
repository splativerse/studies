#include "common.glsl"
layout(local_size_x = 64) in;
Plant f;
bool groundStock = false;
uint plant;
void selectPlant(uint i) {
    plant = i;
    f = plants[i];
}
vec3 world(vec3 q) { return share() && !groundStock ? q : place(q, f.site); }
void projectBound(vec3 q, float pad) {
    vec3 v = viewPoint(q);
    if (any(isnan(v)) || any(isinf(v)) || isnan(pad) || isinf(pad)) {
        atomicOr(h.stats.x, 8);
        return;
    }
    atomicMin(h.bounds.x, key(v.x - pad));
    atomicMin(h.bounds.y, key(v.y - pad));
    atomicMax(h.bounds.z, key(v.x + pad));
    atomicMax(h.bounds.w, key(v.y + pad));
    atomicMin(h.depth.x, key(v.z - pad));
    atomicMax(h.depth.y, key(v.z + pad));
    atomicMin(h.depth.z, key(q.y));
    atomicMax(h.depth.w, key(q.y));
}
bool localBox() { return members() > 1 && grass(plants[0]) && p.tissue.w == 0 && p.form.x <= 2; }
vec3 lowCorner = vec3(1e20), highCorner = vec3(-1e20);
void bound(vec3 q, float pad) {
    if (groundStock || !localBox()) {
        projectBound(place(q, f.site), pad);
        return;
    }
    lowCorner = min(lowCorner, q - pad);
    highCorner = max(highCorner, q + pad);
}
void flushBox() {
    if (!localBox() || lowCorner.x > highCorner.x)
        return;
    for (int j = 0; j < 3; j++) {
        atomicMin(h.boxes[2 * plant][j], key(lowCorner[j]));
        atomicMax(h.boxes[2 * plant + 1][j], key(highCorner[j]));
    }
}
void emit(uint kind, Record r) {
    uint bin = share() ? (groundStock ? FOUNDERS : plant) * KINDS + kind : kind;
    uint i = atomicAdd(h.draw[bin].y, 1);
    if (i >= limits[kind] / (share() ? GROUPS : 1)) {
        atomicOr(h.stats.x, 1);
        return;
    }
    records[recordBase(bin) + i] = r;
}
void crown(vec3 q) {
    atomicMax(h.crown[plant].x, floatBitsToUint(.76 * length(q.xz)));
    atomicMax(h.crown[plant].y, floatBitsToUint(max(0., q.y)));
}
void tube(vec3 a, vec3 b, float r, float s, vec3 color, float ribs) {
    if (pass.pilot != 0 || (r + s) <= 0.)
        return;
    bound(a, r);
    bound(b, s);
    a = world(a);
    b = world(b);
    emit(ribs > .28 ? RIB : TUBE, Record(vec4(a, r), vec4(b, s), vec4(color, ribs), vec4(0)));
}
void stem(vec3 a, vec3 b, float r, float s, vec3 color) { tube(a, b, r, s, color, 0.); }
void blade(vec3 o, vec3 dir, vec3 side, float len, float halfWidth, float bend, float twist, vec3 color,
           float style) {
    if (pass.pilot != 0 || len <= 0.)
        return;
    vec3 end = o + len * (dir - Y * bend);
    bound(o, 0.);
    bound(end, halfWidth);
    bound(mix(o, end, .5) + Y * (len * .25 * bend), halfWidth);
    emit(BLADE, Record(vec4(world(o), len), vec4(rotate(dir, Y, f.site.z), halfWidth),
                       vec4(rotate(side, Y, f.site.z), bend), vec4(color, style * 10. + twist)));
}
void enqueue(uint order, Job j) {
    uint i = atomicAdd(h.jobs[order], 1);
    if (i < JOBS)
        queue[order * JOBS + i] = j;
    else
        atomicOr(h.stats.x, 2);
}
float progress(float birth, uint order) { return sat((age() - birth) / (44. + 1.5 * order - birth)); }
float extent(float g) { return g * (1.6 - .6 * g) + (p.life.x == 1 ? .42 * sat((age() - 50.) / 50.) : 0.); }
float girth(float g) {
    float strength = .92 * f.wood.x + .08 * f.wood.w;
    return pow(g, 1.23) * (1. + p.life.x * (.43 + .42 * strength) * sat((age() - 50.) / 50.));
}
float expansion(float g, float at) { return pow(smoothstep(.02 + .12 * at, .77, g), .56); }
// Reduce locally before merging per-founder dry volume estimates. The CAS
// loop keeps this portable to implementations without shader atomic float.
vec4 stock[3] = vec4[](vec4(0), vec4(0), vec4(0));
void accumulate(uint pool, float amount, bool initial, float len) {
    if (p.options.w == 0 || plant >= FOUNDERS || pass.pilot != 0)
        return;
    stock[pool][initial ? 1 : 0] += amount;
    stock[pool].z += len;
    stock[pool].w++;
}
void woodVolume(uint pool, float volume, float len, bool initial) {
    float rate = (pool == 1 ? .14 : .028) * (1.15 - .55 * f.wood.x);
    accumulate(pool, initial ? volume : volume * rate, initial, len);
}
void bladeVolume(uint profile, float len, float width, bool shed) {
    uvec2 n = p.counts[profile].xy;
    float v = max(1u, n.x * n.y) * len * width * 1.35 * min(.001, len * .009);
    accumulate(0, shed ? v : v * (.9 - .62 * f.wood.x), shed, len);
}
void commitStock() {
    if (p.options.w == 0 || pass.pilot != 0)
        return;
    for (uint pool = 0; pool < 3; pool++) {
        for (int c = 0; c < 4; c++) {
            if (stock[pool][c] == 0.)
                continue;
            uint k = plant * 3 + pool, old = 0;
            for (;;) {
                uint next = floatBitsToUint(uintBitsToFloat(old) + stock[pool][c]);
                uint found = atomicCompSwap(h.stock[k][c], old, next);
                if (found == old)
                    break;
                old = found;
            }
        }
    }
}
// The pilot sees the full potential crown. Only live seasonal leaves unfold.
float leafFlush(float rank) {
    if (rank >= p.season.w)
        return 1.;
    float change = f.cycle.z / p.season.w;
    float flush = 1. - max(p.profiles[0].x, max(f.cycle.x, f.cycle.w > 0. ? 0. : change * .52));
    float start = .6 * (1. - rank / p.season.w);
    float scale = smoothstep(start, start + .4, flush);
    if (scale == 0.)
        atomicAdd(h.crown[0].z, 1);
    return scale;
}
void leaf(vec3 o, vec3 dir, vec3 side, float len, float halfWidth, float bend, float twist, vec3 color,
          uint profile, float style, float rank, bool dead, bool primary) {
    if (len <= 0.)
        return;
    if (pass.pilot != 0) {
        float size = len;
        if (profile != 0)
            size *= 1. + min(p.profiles[profile].z, f.size.x * .09) /
                             (p.profiles[profile].x * (.87 + .13 * f.env.y));
        crown(o + size * (dir - Y * bend));
        atomicAdd(h.crown[plant].z, 1);
        return;
    }
    bool shed = dead || rank < f.cycle.y || (primary && rank < p.life.z) ||
                rank * .94 < max(0., age() - 57.) * (p.life.x == 1 ? .15 : 1.) / 36.;
    if (!shed) {
        float scale = leafFlush(rank);
        if (scale == 0.) return;
        len *= scale;
        halfWidth *= scale;
    }
    bladeVolume(profile, len, halfWidth, shed);
    if (shed) {
        atomicAdd(h.leaves.y, 1);
        if (p.view.z == 0 || p.options.w != 0)
            return;
        o += radial(rank * 437.73) * f.size.x * (.05 + .32 * rank);
        o.y = f.size.x * (.0004 + .009 * rank);
        dir = radial(rank * 7441.41);
        blade(o, dir, cross(dir, Y), len, halfWidth, 0., 0., mix(color, rgb(0xb4641e), .8), 0.);
        return;
    }
    atomicAdd(h.leaves.x, 1);
    color = mix(color, rgb(f.cycle.w > 0. ? 0xd55d13 : 0x9fbb3f), f.cycle.z * (.47 + .5 * rank)) *
            (1. - .32 * f.cycle.x);
    if (profile == 0) {
        blade(o, dir, side, len, halfWidth, bend, twist, color, style);
    } else {
        vec4 t = p.profiles[profile];
        float twig = min(t.z, f.size.x * .09) * len / (t.x * (.87 + .13 * f.env.y));
        bound(o, 0.);
        bound(o + dir * twig, .30 * twig + len);
        emit(SPRAY,
             Record(vec4(world(o), len), vec4(dir, twig), vec4(side, profile), vec4(color, halfWidth)));
        uvec2 n = p.counts[profile].xy;
        atomicMax(h.draw[SPRAY].x, 6u * (1u + n.x * (1u + n.y * (t.w == 1 ? 2u : 1u))));
    }
}
void juvenile(vec3 top) {
    if (age() >= 26. || f.green.w == 0)
        return;
    float len = f.size.x * .12;
    if (f.id.y != 0)
        len = min(len, p.profiles[f.id.y].x);
    len *= (.28 + .72 * smoothstep(0., 13., age())) * (1. - smoothstep(12., 26., age()));
    for (int i = -1; i <= 1; i += 2) {
        vec3 d = unit(vec3(i, .48, .1 * i));
        leaf(top, d, across(d), len, len * (.11 + .22 * f.green.w), .16, .12, f.green.xyz, 0, 0., .5, false,
             true);
    }
}
