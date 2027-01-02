// Shared std430 layout. Storage is reused between runs. Only the header
// and parameter block cross the host boundary during generation.
const int FOUNDERS = 9;
const int GROUPS = 10;
const int KINDS = 6;
const int DRAWS = (GROUPS * KINDS);
const int POSES = 785;
const int JOBS = 16384;
const int BUDS = (32 * 64 * 8 * 5);
const int MASK_WORDS = (FOUNDERS * BUDS / 32);
const int TUBE = 0;
const int RIB = 1;
const int BLADE = 2;
const int SPRAY = 3;
const int FAN = 4;
const int PATCH = 5;
const int RECORDS = 1400000;
const int NODES = 97;
struct Input {
    uvec4 options;     // seed, mode, shelter, years
    vec4 world;        // gravity, wetness, temperature, substrate index
    vec4 air;          // pressure, oxygen, carbon, photon flux
    vec4 genes;        // stature, dominance, forks, spread
    vec4 tissue;       // support, blade width, storage, foliage index
    vec4 form;         // extension, reproduction, pigment, age
    vec4 season;       // tilt, latitude, orbit, deciduousness
    vec4 life;         // lifecycle, fate, dieback, retention
    vec4 plot;         // grass density, decay, wood decay, scale (0 fits)
    vec4 view;         // azimuth, elevation, show drops, show host
    vec4 pigment;      // linear colour and spectral response
    uvec4 run;         // regrow, camera lock, projected center x and y (float bits)
    vec4 profiles[19]; // physical length, width ratio, shoot length, architecture
                       // Automatic [0].xy holds 1 - regrowth and 1 - bloom (fractions)
    uvec4 counts[19];  // branches, leaves per branch
};
struct Plant {
    uvec4 id;  // seed, profile, root count, max order
    vec4 site; // x, z, turn, phase
    vec4 genes;
    vec4 env;   // immersion, water, energy, warmth
    vec4 size;  // reach, earth reach, branch activation, leaf width
    vec4 wood;  // rigidity, storage, succulent, bottle
    vec4 cycle; // rest, loss, tint, autumn
    vec4 fate;  // damage, retention, topple, angle
    vec4 green;
};
struct Job {
    vec4 base;  // displayed position, mature radius
    vec4 axis;  // mature direction, length
    uvec4 id;   // founder, stream, root number, parent dead
    vec4 state; // birth, level, mature base height, detached
};
struct Record {
    vec4 a;
    vec4 b;
    vec4 c;
    vec4 d;
};
struct Header {
    uvec4 draw[DRAWS]; // VkDrawIndirectCommand
    uvec4 jobs;
    uvec4 copies[GROUPS];      // number of poses including founder
    uvec4 stats;               // overflow flags, plants, axes, organs
    uvec4 leaves;              // live, shed, detached axes, dead axes
    ivec4 bounds;              // min x,y, max x,y in camera plane
    ivec4 depth;               // min/max depth and min/max height
    uvec4 crown[FOUNDERS];     // potential radius, height, pilot leaf count, buds
                               // after pilot reset, crown[0].z counts unopened leaves
    vec4 resources[FOUNDERS];  // transmission and water delta
    uvec4 stock[3 * FOUNDERS]; // input, initial, cumulative length, count
    vec4 pools[3];             // input, initial, surface, buried
    vec4 decayed;
    ivec4 boxes[2 * (FOUNDERS + POSES - 1)]; // local min/max before grass instancing
};
