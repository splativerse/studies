# Using the Studies shaders in Splativerse

**Goal** — A Splativerse developer can take a fixed recipe from every study, dispatch its shader on an existing Vulkan device and inspect a known result without the browser or preview renderer. The first acceptance check covers every Plantae preset, all six primitive types, a shared stand and one example from each other study. The catalogue check adds the remaining presets.

Studies maintains the JavaScript models, visual targets, GLSL, input packers, example command recording and compatibility checks. The Splativerse provider owns deterministic graph decisions, stable IDs and placement. The worker and Ray own world transforms, material mapping, lighting, level selection, transitions and GPU draw packing. These sources exercise individual stages. Running the checks below establishes local agreement with Studies. Worker integration and in-engine visual checks are separate.

## Build and run

From the Studies root, use Make, C++17, GLM, Vulkan headers including Vulkan-Hpp, the Vulkan loader and driver, `glslc` and `spirv-val`. The native test uses the first device. It needs Vulkan 1.3 with maintenance4 for Plantae. The other compute shaders target Vulkan 1.1. The host example uses coherent mapped memory and waits for each submission. Use the recording headers for engine code.

```sh
make -C vulkan engine
# Fixture authoring and verification use Node 22+ and the study packages.
npm ci --prefix plantae
npm ci --prefix lithos
npm ci --prefix atmos
npm ci --prefix planet
make -C vulkan engine-test
node vulkan/engine.mjs --all --check
```

The two checks write `vulkan/build/engine/index.json` and `vulkan/build/catalog/index.json`. Each entry points to a case directory. To change one input, use the [comparison controls](README.md) with the same seed. Omit `--check` to prepare a case without running Vulkan.

```sh
node vulkan/engine.mjs cosmos --preset "Galaxy group" --seed 42 \
  --set count=2000 --out vulkan/build/group --check
node vulkan/engine.mjs plantae --preset "Open pine" --seed 171 \
  --set years=30 --out vulkan/build/pine --check
```

Each `case.json` includes the resolved controls, input byte length and `argv` for `build/kernel` **from the vulkan directory**. Replay only locally generated inputs paired with the same revision of the shaders. Counts, offsets and indices are trusted. The following native runs use the default cases from `engine-test`. The field command reads its dispatch sizes from the saved case using Bash and jq.

```bash
cd vulkan
mapfile -t args < <(jq -r '.argv[]' build/engine/cosmos/case.json)
build/kernel "${args[@]}" > build/group.bin
build/kernel --plantae ../plantae/vulkan/build build/engine/plantae/stand/input.bin
```

For changes to a study, prototype in JavaScript, freeze the visual reference, then change the adapter and shader together. Compare images or audio and run the native checks. Record the seed, controls, units and source revision when handing a case to the engine team. When a packed layout changes, update the packer, shader, this document and the case version together. Regenerate old fixtures.

## Compute buffers

For the physical meaning of the outputs and how to combine them, see [Why Studies uses splats](../SPLATS.md).

[dispatch.hpp](dispatch.hpp) records the non-plant passes on a caller-owned command buffer. The caller provides a pipeline, layout and descriptor set. Use exact byte ranges since several kernels use the bound length as their row count. At set 0 bind these storage buffers in order.

| Binding | Contents |
| --- | --- |
| 0 | `input.bin`, little-endian float32, including integer counts stored as floats |
| 1 | `outputFloats` float32 values, compared to `reference.bin` |
| 2 | `scratch` uint32 words, cleared to zero before the first pass |

Use one 4-byte compute push constant for the zero-based pass index. Each `groups` entry gives the X workgroup count for that pass. Y and Z are 1. The helper inserts compute barriers. The caller synchronizes uploads, clears and downstream reads, including cross-queue transfers. [kernel.cpp](kernel.cpp) shows a complete host example.

All symmetric tensors below use xx, xy, xz, yy, yz, zz order. The JavaScript adapters produce the source data. Each shader returns an intermediate result before camera projection or audio monitoring.

| Study and source | What the host supplies | What the shader returns |
| --- | --- | --- |
| Botanist · [claims](claims.comp) | [Community layout](terrain.mjs) in metres, sorted by decreasing plant height | Per XZ cell, rock count, shade count relative to the shortest plant, claim count and one-based base owner row. Zero owner means bare. Row indices are local to this layout. |
| Lithos · [surface](surface.comp) | [One specimen](rock.mjs) sampled in equal-area strata, with geometric and shading normals | 22 floats per disc. Area in m², XYZ in m, tangent covariance in m², area-weighted facing tensor, shading normal and linear RGB. Keep material identity alongside the samples. Field presets use the central specimen. |
| Atmos · [volume](volume.comp) | [Fitted cloud kernels](fluids.mjs) with integrated extinction in m² | Extinction in m⁻¹ at voxel centres, X fastest, then Y, then Z. Input words 1–7 hold grid size, XYZ origin and XYZ spacing in metres. Integrate optical depth along the ray. |
| Planet Lab · [planet](planet.comp) | [Lower layer](planet.mjs) for side B. Five floats give width, height, seconds per tick divided by radius in metres, upper eastward offset in m/s and coupling. Each grid record holds unit XYZ, velocity XYZ in m/s, cover, tower factor and RH percent. | One pass over 128 × 65 directions outputs two floats per node, local moisture transfer and advected veil fraction. [Field convention](../planet/STUDY.md#handoff). |
| Hydros · [hydros](hydros.comp) | Grid width, span and [oriented surface patches](../hydros/src/gaussian.js) from a simulated frame | Interleaved height in metres, foam fraction and ice fraction on the XZ grid, including the endpoints. |
| Cosmos, Nebulae, Astra, Orbis · [field](field.comp) | [Seeded scene](atlas.mjs) with coupled curves, ellipsoids and source lighting | Unprojected 22-float Gaussian rows described below. |
| Sonus, Animalia · [acoustics](acoustics.comp) | [Source samples, absorption, frame offsets, delays and ear parameters](acoustics.mjs) | Direct stereo at 24 kHz, left channel followed by right. Headphone cases append an unshadowed mono channel for reflections. Reflections, gain and fade belong to the monitor. |

Acoustic cases use version 2 when headphones or a smoothed attack are enabled. Existing version 1 cases retain ordinary stereo. The host calculates each slant distance including height. Frame records start at float 515. A negative sample count requests a 48-sample smoothstep at the start of the event after filtering. Use its absolute value as the length.

A negative band count at float 1 selects headphones and expands the frame stride from 8 to 11 floats. The first six still carry window base, source offset, sample count, distance and both delays. The last five give gain, near ear index (0 left), delay in samples, shadow pole and treble gain. Each of the three planar output channels has the length given at float 0, including 96 samples of filter padding. Use the pre-shadow mono channel without the padding for the [listener's echoes](../acoustics/README.md#headphones). Both modes use the existing two passes and bindings.

For fields, word 10 gives the source count N. The first 234 floats include the preview header and quadrature stencils. Each 36-float source holds an [atlas row](../atlas/field.js), sigma, four XYZ Bézier controls and a weight gradient. The last N+1 floats are cumulative output row offsets starting at zero. A zero sigma keeps one ellipsoid. A cubic span expands to 3, 6 or 12 moment-matched Gaussians. A piecewise cubic spline can supply one span per record. Preserve the source offsets for grouping.

Each output row holds centre XYZ, covariance, integrated weight, intrinsic RGB, component, four incident fluxes and four optical depths. These are scene coordinates. See `stats.scale` for catalogue diameter or body radius in scene units. Apply the chosen world scale to centres and its square to covariance. Weight alone cannot determine opacity. The [comparison guide](README.md#source-contract-for-splativerse) explains the lighting and opacity conventions.

## Plantae

[growth.hpp](../plantae/vulkan/growth.hpp) exposes two C++17 command recorders. The [layout](../plantae/vulkan/layout.h) is shared with GLSL. Use set 0, the header's `bindings` and `bufferBytes` arrays and an 8-byte compute push range. Bind storage buffers for input, state, plants, work, paths, records and poses at 0–5 and 7. Binding 6 is reserved for preview shadows. State and work also require transfer destination usage with offset zero. Reuse the scratch allocation across sequential jobs.

1. Upload the [packed 800-byte recipe](../plantae/vulkan/study.mjs) and pass the same Input to `recordGrowth`. Its lookup callback returns a cached pipeline by stem, for example `grow` loads `grow.comp.spv`. Reject any nonzero `Header.stats.x`.
2. For each populated bin b, the primitive kind is b modulo 6 in tube, rib, blade, spray, fan, patch order. The group is floor(b / 6). Divide `draw[b].y` by `copies[group].x` to get the number of 64-byte source records. Multiply by `draw[b].x` for the unique vertex count. Use 64-bit arithmetic.
3. `recordExpansion` runs [expand.comp](../plantae/vulkan/expand.comp) using the same [geometry](../plantae/vulkan/geometry.glsl) as the preview. Binding 4 becomes a triangle-list output after growth. Pass the bin, first vertex and count. Split large bins on triangle boundaries. Consume only the requested prefix and allow workgroup padding up to the descriptor range. Copy or consume each chunk before reusing it.
4. Each vertex is three float4s, 48 bytes total. XYZ is in local metres with +Y up. Interpolate position.w as a cutout margin and discard negative values. A zero normal calls for a face normal. The last vector carries linear RGB including study tint. Skip degenerate triangles. Supply engine material IDs separately.
5. If `sharedPoses(input)` is true, groups 0–8 contain founder-local geometry. Pose `group * POSES + i` stores x, z, turn, unused. Rotate by turn radians around +Y, then translate by (x, 0, z). Rotate normals too. Group 9 holds already placed ground material. In unshared runs geometry is already placed. GPU append order cannot provide stable identity.

For seasonal renewal, `Input.profiles[0].xy` in the unused Automatic row holds the withheld fractions `1 - regrowth / 100` and `1 - bloom / 100`. Zero-filled values let the season drive both. The input remains 800 bytes. Keep age and seed fixed to vary the crown on mature wood. After `recordGrowth`, `Header.leaves.xy` counts live and shed foliage and `Header.crown[0].z` counts unopened sites across the generated plants. The stand pilot uses that slot for potential foliage and clears it before final growth.

The default runner checks one entire primitive per populated bin and reports JSON counts. To write all unique vertices, append an empty directory. Files are `header.bin`, the fixed-capacity `poses.bin` and one `BIN-FIRSTVERTEX.bin` per chunk. Read only the active pose ranges.

```sh
# From the Studies root after engine-test
mesh=$(mktemp -d)
vulkan/build/kernel --plantae plantae/vulkan/build vulkan/build/engine/plantae/stand/input.bin "$mesh"
```

The seed 42 stand should have 1,856 blade records, 53 seed heads and 107 poses. Compare native Rust data separately with the [prairie fixture](../plantae/vulkan/README.md#shared-ray-compatibility-check). The Rust blade and pose layouts need repacking. Other plant forms still need provider mapping.

## What the checks establish

[engine.mjs](engine.mjs) checks finite results, output size and numerical agreement. Botanist counts must match exactly. Field light channels must survive unchanged. Solo plants check branch and leaf counts with allowances for lichen and shedding. The fixed stand checks pose and organ counts. Custom stands get structural checks only. These tests do not establish visual parity, timing or transition quality.

Keep detailed triangles for near views. For Ray's existing mesh route, retain contiguous, non-overlapping triangle ranges per material for optical grouping. Test silhouettes, shadows and coverage at decreasing projected sizes. Direct submission of curves or precomputed levels and the final collapse across different materials still need agreement with Ray. Keep those decisions out of the study shaders.
