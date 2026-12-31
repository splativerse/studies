// One ordinary splat or a Gaussian swept along a cubic segment. The center
// and tangent moment of each piece use the same stencils as atlas/bezier.js.
void source(int j, int pieces) {
    float sigma = x[j + 22];
    if (sigma == 0.) {
        mat3 C = mat3(xyz(j + 3), x[j + 4], x[j + 6], x[j + 7], x[j + 5], x[j + 7], x[j + 8]);
        splat(j, xyz(j), C, x[j + 9]);
        return;
    }
    mat4x3 P = mat4x3(xyz(j + 23), xyz(j + 26), xyz(j + 29), xyz(j + 32));
    float arc = distance(P[0], P[1]) + distance(P[1], P[2]) + distance(P[2], P[3]);
    int n = pieces > 0 ? pieces : arc > 26. * sigma ? 12 : arc > 10. * sigma ? 6 : 3;
    for (int i = 0; i < n; i++) {
        int q = 24 + 10 * (n - 3 + i);
        vec3 center = P * vec4(xyz(q), x[q + 3]);
        vec3 axis = P * vec4(xyz(q + 4), x[q + 7]);
        splat(j, center, mat3(sigma * sigma) + outerProduct(axis, axis),
              x[j + 9] * x[q + 8] * (1. + x[q + 9] * x[j + 35]));
    }
}
