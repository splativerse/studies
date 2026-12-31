// Surfaces of revolution share the tapered stem primitive.
// Replay the same pick stream for a terminal site, including the optional
// second draw for ripening in grow.js. Zero scale denotes a lost parent.
uint budSeed(uint index) {
    uint s = f.id.x ^ 0x8174u;
    for (uint i = 0; i < index; i++) {
        draw(s);
        if (p.form.y == 4) {
            if (i != 0 && rnd(s) > .37)
                continue;
        }
        draw(s);
        draw(s);
    }
    return s;
}
void organ(vec3 o, vec3 d, uint seed, float growth, uint count) {
    if (pass.pilot != 0 || p.form.y == 0 || age() <= 36. || f.cycle.x >= .85 || growth == 0.)
        return;
    float size = smoothstep(36., 50., age()) * growth;
    uint rng = seed;
    draw(rng);
    if (p.form.y == 4 && seed != (f.id.x ^ 0x8174u) && rnd(rng) > .37)
        return;
    float weight = rnd(rng), turn = rnd(rng) * (p.form.y == 4 ? TAU : 6.28);
    vec3 side = unit(cross(d, abs(d.y) > .91 ? X : Y));
    if (p.form.y == 4) {

        float s = min(.32, f.size.x * (.23 + .15 * weight)) * size;
        vec3 straw = mix(rgb(0xcba151), rgb(0xffe6a0), .4 + .35 * cos(turn));
        stem(o, o + s * d, .006 * s, 0., straw);
        for (int i = 0; i < 18; i++) {
            float t = i / 18.;
            vec3 a = o + d * s * (.48 + .5 * t);
            vec3 v = unit(d + rotate(side, d, turn + i * 2.75) * (.39 - .28 * t)) * s * (.135 - .06 * t);
            float w = .014 * s * (1. - .5 * t);
            stem(a, a + .45 * v, 0., w, straw);
            stem(a + .45 * v, a + 1.65 * v, w, 0., straw * 1.32);
        }
    } else if (p.form.y == 1) {
        vec3 a = radians(p.season.xyz);
        float summer = .5 + .5 * sin(a.z) * sign(a.y);
        float strength = sat(4. * abs(sin(a.y)) * sin(a.x));
        float bloom = min(1. - p.profiles[0].y, sat(1. - f.cycle.x / .85) * mix(1., summer, strength));
        if (bloom <= 0.) return;
        size *= sqrt(bloom);
        float s = min(.036, f.size.x * (.044 + .11 / sqrt(float(count)))) * size * (.8 + .4 * weight);
        uint palette[5] = uint[](0xe34749, 0xffb51b, 0xfff1c8, 0xa352bf, 0xf45b90);
        vec3 petal = rgb(palette[f.id.x % 5]);
        uint count = 5 + f.id.x % 5;
        for (uint j = 0; j < count; j++) {
            vec3 v = rotate(side, d, turn + TAU * j / count);
            blade(o, v, cross(v, d), s, .44 * s, 0., 1. - bloom, petal, 3.);
        }
        vec3 gold = rgb(0xf09a0c);
        stem(o, o + .25 * s * d, .29 * s, .24 * s, gold);
        stem(o + .25 * s * d, o + .4 * s * d, .24 * s, 0., gold * 1.5);
        for (int j = 0; j < 7; j++)
            stem(o, o + (d + .27 * rotate(side, d, turn + TAU * j / 7.)) * .59 * s, .035 * s, .017 * s, gold);
    } else {
        bool nut = p.form.y == 3;
        float s =
            min(nut ? .026 : .009, f.size.x * (.044 + .11 / sqrt(float(count)))) * size * (.8 + .4 * weight);
        vec3 end = o + unit(vec3(d.x, -.48, d.z)) * 1.12 * s;
        stem(o, end, .039 * s, .03 * s, rgb(0x6e6325));
        vec3 c = rgb(nut ? 0xa4501b : 0xd32424);
        float r = 0.;
        for (int i = 1; i <= 6; i++) {
            float w = (nut ? .39 : .51) * s * sqrt(max(0., 1. - sq(i / 3. - 1.)));
            stem(end - Y * s * ((i - 1) / 6.), end - Y * s * (i / 6.), r, w, c);
            r = w;
        }
        if (nut) {
            stem(end + .04 * s * Y, end - .18 * s * Y, 0., .43 * s, rgb(0x65411f));
            stem(end - .18 * s * Y, end - .35 * s * Y, .43 * s, .39 * s, rgb(0x65411f));
        }
    }
    atomicAdd(h.stats.w, 1);
}
