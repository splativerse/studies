# Plantae shader development

Use the [local comparison workflow](../../vulkan/README.md) from the repository root. All presets use the same parameter path. The JavaScript reference builds straight from the working tree and renders in Chromium. The GPU path takes the recipe and model tables. It generates and draws the plant without receiving a mesh or a precomputed growth graph.

```sh
node vulkan/compare.mjs plantae --preset "Open pine" --seed 171 --size 384 \
  --out plantae/vulkan/build/pine --js-only
node vulkan/compare.mjs plantae --target plantae/vulkan/build/pine \
  --out plantae/vulkan/build/pine-candidate
```

The JS bounding box fixes the orthographic scale and projected centre. Both paths use the same camera angles and sample at twice the output width and height. Set `--scale` in metres across the view to compare physical sizes between recipes. Use `--azimuth` and `--elevation` in degrees, or `--hide-drops` and `--hide-host` to isolate the living plant. `--input` accepts a saved Plantae specimen. Use `--set` for model controls and stand settings such as `mode=Mixed`, `shelter=false` or `years=30`.

In `comparison.png`, charcoal is shared coverage, orange is JS only and blue is Vulkan only. The overlap is the intersection divided by the union of the two masks. It can change with resolution and background threshold. Check the two images as well as the measurements. In a shared grass stand, live leaves and reproductive organs count the founders. Drawn blades includes repeated poses.

For Splativerse, see the [native shader contract and mesh export](../../vulkan/ENGINE.md#plantae).

## Spring renewal from the CLI

Build the browser study after changing JavaScript. Use the CLI to inspect a specimen and save its parameters. Freeze the reference image and camera before editing GLSL.

```sh
npm run build --prefix plantae
d=plantae/vulkan/build/renewal
mkdir -p "$d"
./study plantae --preset "Spring renewal" --seed 42 \
  --set regrowth=35 --set bloom=42 --json "$d/spring.json" --preview "$d/spring.png"
node vulkan/compare.mjs plantae --input "$d/spring.json" --size 384 \
  --js-only --out "$d/target-partial"
```

Replay the frozen case after each shader change. Inspect `partial/comparison.png` and `partial/report.json`.

```sh
node vulkan/compare.mjs plantae --target "$d/target-partial" --out "$d/partial"
```

Expect 71 axes, 415 live sprays, 293 unopened sites, no shed foliage and 54 flowers. Check the bare branches too. With seed 1729, `regrowth=0` and `bloom=100`, the flowers reveal whether shoot angles and attachment sites agree. To check the seasonal forcing, leave both ceilings at 100 and change `orbit`. The direct renderer's `--regrow` flag is a separate grass instancing diagnostic.

## Where to edit

| Change in JavaScript | Follow through in GLSL |
| --- | --- |
| New preset using existing fields | [study.mjs](study.mjs) reads the model at launch. Add a seeded comparison and check the trait that distinguishes it. |
| New control, foliage profile or unit | Update the packer, [layout.h](layout.h) and index mappings together. Check the C++ layout assertions and regenerate targets. |
| Climate, gravity, season, competition | [environment.comp](environment.comp) and [common.glsl](common.glsl). Stands run an initial growth pass before applying site feedback. |
| New growth habit, branch order, clone or organ | [roots.comp](roots.comp), [grow.comp](grow.comp), [forms.comp](forms.comp), [palm.comp](palm.comp), [lichen.comp](lichen.comp), [buds.comp](buds.comp) and [organs.glsl](organs.glsl). |
| Fallen material and decay | [litter.comp](litter.comp). The three pools track dry-volume proxies in cubic metres. |
| Geometry, poses or shading | [emit.glsl](emit.glsl), [bounds.comp](bounds.comp), [finish.comp](finish.comp), [geometry.glsl](geometry.glsl), [expand.comp](expand.comp), [plant.vert](plant.vert), [plant.frag](plant.frag) and [shadow.frag](shadow.frag). |

[growth.hpp](growth.hpp) records the growth passes and barriers. [render.cpp](render.cpp) adds shadows and indirect draws. Set 0 binds the 800-byte input, header, population, job queue, paths, geometry records, comparison shadow sampler and poses in that order. A 64-byte record describes one procedural primitive. A 16-byte pose supplies translation and rotation. Job queues and output regions have fixed capacities. The runner reports overflow and suppresses unsafe draws. The local harness reserves large scratch buffers independently of the record counts.

## Verification and timing

```sh
make -C plantae/vulkan test
node plantae/vulkan/study.mjs --preset "Open pine" --seed 171 --preview plantae/vulkan/build/pine.png
node plantae/vulkan/bench.mjs
```

The benchmark alternates six runs per path at 768 px. Each run discards three warmups and takes the median of 61 samples. Timestamps cover growth, shadow and colour drawing. Compilation, PNG readback and application integration are outside the interval. Use `--regrow` on the direct renderer for the comparison path.

For Prairie grass at seed 42, Stand, Seed heads, density 70, nine founders share 1,856 blade records across 107 poses. Regrowing uses 22,048 blade records. The active blade and pose byte ratio is 11.7×. Both draw 4,893,216 vertices per pass. A local RX 7900 XTX run measured about 1.20 ms shared and 1.24 ms regrown. Another workload was using the GPU. Treat these as approximate observations. Repeat on an idle device before ranking either path.

At seed 42 the preset checks match total live, pending and shed leaf counts. **Dieback & retention** differs in which leaves have dropped. JavaScript samples spray sizes in depth-first order while Vulkan samples per shoot. Differences in potential crown size can change competition in a stand. In **Spring renewal** at seed 171 with `mode=Stand`, `stature=4`, `regrowth=25` and `bloom=55`, JS produced 553 axes and 414 flowers. Vulkan produced 562 axes and 421 flowers. Silhouette overlap at 512 px was 71.1%.

Lichen growth, windfall and fallen material are approximations. Ground materials, browser animation and full PBR lighting remain outside this comparison. Use the JS model as the visual reference. Splativerse can retain deterministic graph decisions upstream and reuse the expansion and instancing stages separately.

## Shared Ray compatibility check

From the Studies root, run `node plantae/vulkan/prairie.mjs` to create `plantae/vulkan/build/prairie.json`. This fixed case uses seed 42, Prairie grass, Stand, Seed heads and density 70. It contains nine root-local shapes and 107 placements including the founders. Each shape has untessellated blade parameters, linear RGB, seed head anchors and full reference geometry. For an independent comparison, set `PLANTAE` to the compiled Modules example executable and run the following.

```sh
d=$(mktemp -d)
"$PLANTAE" stand --preset "Prairie grass" --seed 42 --set mode=Stand \
  --set "reproduction=Seed heads" --set grassDensity=70 --json "$d/stand.json" \
  --export "blades=$d/blades.bin" --export "poses=$d/poses.bin"
node plantae/vulkan/prairie.mjs "$d/stand.json" "$d/blades.bin" "$d/poses.bin"
```

The check compares the Rust exporter at Modules `b949d3e` with the JS study. It checks the founder seeds, blade shapes, head attachments, side length, placement sources, transforms and packed blade and pose data. The full mesh is provided for downstream checks. It uses full detail on all nine founders. The ordinary comparison viewer simplifies some repeats.

- Positions and lengths are in local metres, Y up. Apply the pose's positive Y rotation in radians, then translate by (x, 0, z). The worker owns the conversion to its tile coordinates, scale and yaw in degrees. Keep the world origin in double precision.
- Shape and placement IDs are separate opaque strings scoped to this fixed example. In a live world the provider must preserve identity across tile and detail changes. GPU append order is unstable.
- Rust's 64-byte upright blade record holds origin and length, direction and half-width, side and bend, linear RGB and twist. Its 16-byte pose starts with a uint32 founder index followed by x, z and turn as float32. The Studies shader instead groups poses by founder and reads (x, z, turn, unused). Repack before uploading.
- Each blade's `firstTriangle` and `triangleCount` refer to the original triangle order of its founder's Blades mesh. These are grouping hints for Ray's `parametric::OpticalPiece`. The one-sided area, spatial covariance in square metres, facing distribution and material matter for lighting. Preserve the original triangles for close views.

At Ray `378ea0e5`, `src/apps/ray/splat_levels.h` builds levels by material. `LevelPass::pick` in `splat.cpp` selects detail and `live_land.cpp` manages terrain and stand transitions. Ray owns culling, transitions and packing the per-frame `LevelDraw`. The planetary worker supplies model references and placements. Direct submission of arbitrary curves or a study-built hierarchy would require a separate interface.

A CPU check of the 37,120 founder blade triangles alone, in their local frames with one material and no repeated poses, produced 1,856 → 464 → 116 → 29 → 8 → 2 → 1 splats. The summed one-sided area was 1.66504 m² at every level. This verifies grouping and area conservation only. Compare placed extents, silhouette coverage and shadow at fixed views before choosing a transition. A mixed forest needs an explicit material approximation to collapse its final per-material levels into one splat.
