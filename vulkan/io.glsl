layout(std430, binding = 0) readonly buffer Parameters { float x[]; };
layout(std430, binding = 1) buffer Result { float y[]; };
layout(std430, binding = 2) buffer Scratch { uint tmp[]; };
layout(push_constant) uniform Stage { uint pass; };
vec3 xyz(int i) { return vec3(x[i], x[i + 1], x[i + 2]); }
void storeRGB(int i, vec3 c) {
    y[3 * i] = c.r;
    y[3 * i + 1] = c.g;
    y[3 * i + 2] = c.b;
}
// Portable scatter-add, also for devices without shaderAtomicFloat.
void add(int i, float value) {
    uint old = 0;
    for (;;) {
        uint next = floatBitsToUint(uintBitsToFloat(old) + value);
        uint prev = atomicCompSwap(tmp[i], old, next);
        if (old == prev)
            return;
        old = prev;
    }
}
float readAt(int i) { return uintBitsToFloat(tmp[i]); }
