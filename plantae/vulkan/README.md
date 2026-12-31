# Plantae shader development

Use the [local comparison workflow](../../vulkan/README.md) from the repository root. All 29 current presets use the same parameter path. The JavaScript reference builds straight from the working tree and renders in Chromium. The GPU path takes the recipe and model tables. It generates and draws the plant without receiving a mesh or a precomputed growth graph.

```sh
node vulkan/compare.mjs plantae --preset "Open pine" --seed 171 --size 384 \
  --out plantae/vulkan/build/pine --js-only
node vulkan/compare.mjs plantae --target plantae/vulkan/build/pine \
  --out plantae/vulkan/build/pine-candidate
```

The JS bounding box fixes the orthographic scale and projected centre. Both paths use the same camera angles and sample at twice the output width and height. Set `--scale` in metres across the view to compare physical sizes between recipes. Use `--azimuth` and `--elevation` in degrees, or `--hide-drops` and `--hide-host` to isolate the living plant. `--input` accepts a saved Plantae specimen. Use `--set` for model controls and stand settings such as `mode=Mixed`, `shelter=false` or `years=30`.

In `comparison.png`, charcoal is shared coverage, orange is JS only and blue is Vulkan only. The overlap is the intersection divided by the union of the two masks. It can change with resolution and background threshold. Check the two images as well as the measurements. In a shared grass stand, live leaves and reproductive organs count the founders. Drawn blades includes repeated poses.

## Where to edit

| Change in JavaScript | Follow through in GLSL |
| --- | --- |
| New preset using existing fields | [study.mjs](study.mjs) reads the model at launch. Add a seeded comparison and check the trait that distinguishes it. |
| New control, foliage profile or unit | Update the packer, [layout.h](layout.h) and index mappings together. Check the C++ layout assertions and regenerate targets. |
| Climate, gravity, season, competition | [environment.comp](environment.comp) and [common.glsl](common.glsl). Stands run an initial growth pass before applying site feedback. |
| New growth habit, branch order, clone or organ | [roots.comp](roots.comp), [grow.comp](grow.comp), [forms.comp](forms.comp), [palm.comp](palm.comp), [lichen.comp](lichen.comp), [buds.comp](buds.comp) and [organs.glsl](organs.glsl). |
| Fallen material and decay | [litter.comp](litter.comp). The three pools track dry-volume proxies in cubic metres. |
| Geometry, poses or shading | [emit.glsl](emit.glsl), [bounds.comp](bounds.comp), [finish.comp](finish.comp), [plant.vert](plant.vert), [plant.frag](plant.frag) and [shadow.frag](shadow.frag). |

[render.cpp](render.cpp) records the dispatch order, barriers, shadow pass and indirect draws. Set 0 binds the 800-byte input, header, population, job queue, paths, geometry records, comparison shadow sampler and poses in that order. A 64-byte record describes one procedural primitive. A 16-byte pose supplies translation and rotation. Job queues and output regions have fixed capacities. The runner reports overflow and suppresses unsafe draws. The local harness reserves large scratch buffers independently of the record counts.

## Verification and timing

```sh
make -C plantae/vulkan test
node plantae/vulkan/study.mjs --preset "Open pine" --seed 171 --preview plantae/vulkan/build/pine.png
node plantae/vulkan/bench.mjs
```

The benchmark alternates six runs per path at 768 px. Each run discards three warmups and takes the median of 61 samples. Timestamps cover growth, shadow and colour drawing. Compilation, PNG readback and application integration are outside the interval. Use `--regrow` on the direct renderer for the comparison path.

For Prairie grass at seed 42, Stand, Seed heads, density 70, nine founders share 1,856 blade records across 107 poses. Regrowing uses 22,048 blade records. The active blade and pose byte ratio is 11.7×. Both draw 4,893,216 vertices per pass. A local RX 7900 XTX run measured about 1.20 ms shared and 1.24 ms regrown. Another workload was using the GPU. Treat these as approximate observations. Repeat on an idle device before ranking either path.

At seed 42 the preset checks match total live plus shed leaf counts. Two presets differ in which leaves have dropped. Lichen growth, windfall and fallen material are approximations. Ground materials, browser animation and full PBR lighting remain outside this comparison. Use the JS model as the visual reference. Splativerse can retain deterministic graph decisions upstream and reuse the expansion and instancing stages separately.
