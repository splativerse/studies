// Extinction in m^-1. Each Gaussian stores integrated extinction in m^2.
// Accumulate on the physical grid before transport so near matter occludes far matter.
int n, N;
vec3 stepM;
int addr(ivec3 a) { return a.x + n * (a.y + n * a.z); }
void deposit(int k) {
    int j = 24 + 10 * k;
    vec3 origin = xyz(2);
    vec3 center = (xyz(j) - origin) / stepM - .5;
    mat3 C = mat3(xyz(j + 3), x[j + 4], x[j + 6], x[j + 7], x[j + 5], x[j + 7], x[j + 8]);
    mat3 invC = inverse(C);
    vec3 r = 3.5 * sqrt(vec3(C[0].x, C[1].y, C[2].z)) / stepM;
    ivec3 lo = ivec3(max(ceil(center - r), 0.)), hi = ivec3(min(floor(center + r), float(n - 1)));
    float sum = 0.;
    for (int sweep = 0; sweep < 2; sweep++) {
        for (int c = lo.z; c <= hi.z; c++)
            for (int b = lo.y; b <= hi.y; b++)
                for (int a = lo.x; a <= hi.x; a++) {
                    ivec3 pos = ivec3(a, b, c);
                    vec3 d = (vec3(pos) - center) * stepM;
                    float q = dot(d, invC * d);
                    if (q > 12.25)
                        continue;
                    float weight = exp(-.5 * q);
                    if (sweep == 0)
                        sum += weight;
                    else
                        add(addr(pos), weight * sum);
                }
        if (sweep == 0)
            sum = x[j + 9] / (max(sum, 1e-30) * stepM.x * stepM.y * stepM.z);
    }
}
