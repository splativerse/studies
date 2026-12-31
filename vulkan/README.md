# Comparing JavaScript and Vulkan locally

Design in the study's JavaScript first. Choose a seed and controls, inspect the result, and freeze a target. Change the shader until it reproduces the features that matter for that study. Keep the sources here for Splativerse to consume. The browser and published site have no Vulkan dependency.

For engine integration, [build and verify the raw compute outputs](ENGINE.md). The same recipes drive both workflows.

## First comparison

Run from the repository root. The local tools use Node.js 22+, Make, a C++17 compiler, Vulkan headers including Vulkan-Hpp, the Vulkan loader and a driver, `glslc` and `spirv-val`. The shared runner also needs GLM. The compute comparisons use Vulkan 1.1, ImageMagick 7 with the `magick` command and DejaVu Sans. [Plantae](../plantae/vulkan/) uses Vulkan 1.3, GLM, libpng and local Chromium with WebGL 2. Install the study packages once as needed. Botanist imports Plantae and Lithos.

```sh
npm ci --prefix cli
npm ci --prefix plantae
npm ci --prefix lithos
npm ci --prefix atmos
npm ci --prefix planet
node vulkan/compare.mjs --list
node vulkan/compare.mjs plantae --list
node vulkan/compare.mjs plantae --preset "Prairie grass" --seed 42 \
  --set mode=Stand --set "reproduction=Seed heads" --set grassDensity=70 \
  --out vulkan/build/prairie --js-only
node vulkan/compare.mjs plantae --target vulkan/build/prairie --out vulkan/build/candidate
```

Use the [CLI setup](../cli/README.md) to locate Chromium if needed. The shader runner uses the first Vulkan device. The comparison command builds changed native code, compiles local GLSL to SPIR-V and validates each changed module. No separate build step is needed.

1. Edit the JavaScript source and run with `--js-only`. Inspect `javascript.png` and the resolved controls in `target.json`. Pick a fresh directory when you want to keep an earlier result.
2. Edit GLSL and use `--target DIR` with the same study. This holds the reference fixed. Use a separate `--out` to keep multiple candidates. Omit both switches for a fresh side-by-side run.
3. Inspect `comparison.png` and `report.json`. Check a second seed, angle and apparent size. Compare the actual rendered subject. Empty background can make full-frame RMS error look deceptively good.
4. If the JavaScript and shader agree but the object looks wrong, change the model or its representation and capture a new target. Refresh targets after a buffer layout change. Run `make -C vulkan test` for the local GPU checks, and the relevant study's `npm test` and `npm run build` for browser changes.

Only replay targets created locally. Keep the whole target directory together. Compute targets store the actual float32 input in `input.bin` and expected output in `reference.bin`. Plantae stores the recipe, camera and reference image and repacks the recipe through the local model tables. A fresh run accepts `--input` JSON with module, preset, seed and parameters, then applies `--set key=value` overrides. The builder handles model controls for the stages below. Browser actions, textures, panels and saved UI state are outside this format.

## Hand off one case

For example, follow a Cosmos galaxy group from a frozen preview to unprojected Gaussian rows. Run from the repository root after setup.

```sh
case_dir=$(mktemp -d)
node vulkan/compare.mjs cosmos --preset "Galaxy group" --seed 42 \
  --set count=2000 --js-only --out "$case_dir/reference"
node vulkan/compare.mjs cosmos --target "$case_dir/reference" --out "$case_dir/candidate"
make -C vulkan engine
node vulkan/engine.mjs cosmos --input "$case_dir/reference/target.json" \
  --check --out "$case_dir/native"
```

Inspect `candidate/comparison.png` under `$case_dir`. The preview replays the frozen buffers. The native run uses the saved controls to regenerate the field from the current JavaScript. At seed 42 this example yielded 2,144 sources including 468 curves and expanded to 4,052 Gaussian rows. The count control sets the generation budget. Coupling and curve expansion change the output count.

Share the source revision, commands, observed result and any visible differences. The [native case](ENGINE.md#build-and-run) includes the dispatch arguments and a reference buffer. For a change that affects both source generation and shader behaviour, keep the original target and generate a second one so the engine team can distinguish the two changes.

## What runs on the GPU

| Study | JavaScript supplies | Shader and comparison |
| --- | --- | --- |
| [Plantae](../plantae/vulkan/) | Recipe, profiles and a camera fitted to the JS geometry | Growth, organs, placement, instancing, shadow and colour passes. Compare counts and silhouette intersection over union. |
| [Botanist](botanist.comp) | Climate survey, terrain, community layout and poses | Top-down ground, spacing and shade claims in metres. Compares filled regions without SVG outlines. |
| [Lithos](lithos.comp) | Single specimen, triangle reference and area-stratified surface samples | Ray intersections with tangent discs, foreground weighting and diffuse shading. Compares RGB and coverage. Field presets use their central specimen. |
| [Atmos](atmos.comp) | Cloud field, Gaussian fit and camera | Reconstruct extinction, transport sunlight and sky light, then march view rays. Compares premultiplied RGB over black. |
| [Planet Lab](planet.comp) | Seeded weather, terrain response and local cloud estimates from [Ventus](../planet/src/ventus.js) | Transport moisture into the upper layer. Red shows local transfer and cyan shows downwind spread on the 128 × 65 grid. The grid size is fixed. |
| [Hydros](hydros.comp) | Fluid simulation at the requested time and oriented Gaussian tangent patches | Reconstruct height in metres and foam and ice fractions. Raw channels drive the metrics. Both previews use the same slope light. |
| [Orbis, Astra, Nebulae and Cosmos](atlas.comp) | Seeded fields, intrinsic colours, embedded light data and curve coupling | Expand cubic sweeps, project covariance, scatter light and resolve dust and exposure. Compare against the study's software projector. |
| [Sonus and Animalia](acoustics.comp) | 3D source events, atmospheric loss coefficients, timing and ear parameters | Windowed FFT propagation and overlap-add. Headphone cases compare both ears and the unshadowed echo input. Both WAV files and spectrograms use the same JS reflections, gain and fade. |

```sh
node vulkan/compare.mjs botanist --input cli/prairie.json
node vulkan/compare.mjs lithos --input cli/sandstone.json
node vulkan/compare.mjs atmos --input cli/cloud.json
node vulkan/compare.mjs hydros --preset "Swell over a shelf" --set time=2.5
node vulkan/compare.mjs orbis --preset "Growth paths"
node vulkan/compare.mjs astra --preset O3V
node vulkan/compare.mjs nebulae --preset "Stellar nursery" --set power=2
node vulkan/compare.mjs cosmos --preset "Galaxy group" --seed 42 --set zoom=4 --set count=8000
node vulkan/compare.mjs sonus --preset "Martian wind"
node vulkan/compare.mjs sonus --preset "In-cloud roll" --seed 1729 --set binaural=1 --set yaw=30
node vulkan/compare.mjs animalia --preset "Raven echo"
```

Compute panels show the target, GPU result and absolute display difference amplified 32 times. The report uses the original channel values. A few faint edge differences are expected because the JS atlas uses lookup tables and 8-bit output. Atomic additions may also round differently across runs. Audio uses a fixed 640 × 120 spectrogram at 24 kHz. `--size` controls spatial images.

## Ray's level-of-detail hierarchy

See [Why Studies uses splats](../SPLATS.md) for the choice of shape, lighting channels and illustrated surface and cloud comparisons.

Up close, Ray draws detailed geometry. As the projected footprint shrinks, a surface can become many splats, then progressively fewer, then a single splat for the whole object. Coarsening continues across object boundaries. One splat can stand for a tree, then a grove, and eventually an entire patch of forest on the horizon.

Evaluate each transition at the size where it will be seen. For a tree, inspect gaps between branches and the outline of the crown. For a forest patch, check the skyline, light passing through the canopy and the patch's response to changing illumination. Move the camera across the transition in both directions to catch jumps in coverage or brightness.

The [Cosmos coarsener](../cosmos/src/coarsen.js) shows how to combine compatible Gaussian contributions while retaining total weight, centre, spatial extent and a mapping back to the children. A forest also needs a model for occlusion and lighting. Summing the colours of trees hidden behind each other would overstate their contribution.

## Check representation loss before shader error

For Lithos, open `fit.png` first. It compares triangles against the JS splat fit and amplifies error four times. The [sampler](rock.mjs) distributes a fixed budget by cumulative face area, with separate geometric normals, shading normals and linear colour. Rays intersect a tangent plane with a finite Gaussian footprint. Nearest-layer selection penalizes hits far from the sample centre. Coverage comes from accumulated support. The opaque-surface approximation can round ridges and expand silhouettes.

```sh
node vulkan/lod.mjs
node vulkan/lod.mjs --seed 71 --set yaw=1.6 --set count=8192
```

Each run writes `vulkan/build/lod/handoff.png` and `report.json`. Four orthographic zooms simulate decreasing apparent size with 4 × 4 samples per pixel. The left column is the mesh. The middle is the Vulkan surface. Compare lost and excess coverage relative to mesh area, RMS over occupied pixels and summed display luma. This test holds the splat budget fixed and covers only the first geometry-to-splats transition. Progressive reduction and grouping across objects remain untested here.

For Atmos, `fitAlphaMAE` compares the fitted volume to the original cloud's opacity over nonempty pixels. The separate shader error compares the same fit on both backends. Each kernel stores integrated extinction in square metres. Reconstruction conserves it on a grid in inverse metres, and each view step converts optical depth to opacity. Hydros instead normalizes overlapping tangents to define one surface.

## Source contract for Splativerse

[The compute runner](kernel.cpp) binds [three buffers](io.glsl) at set 0. Binding 0 holds float32 inputs, 1 receives float32 results and 2 is cleared uint32 scratch. A uint push constant selects the pass. The adapter for each study writes the header, rows and per-pass invocation counts. Dispatches have a compute memory barrier between them. This diagnostic runner uses host-visible memory and portable atomic accumulation. Measure performance separately in the planetary worker.

[Atlas rows](../atlas/field.js) retain centre, six covariance values in xx, xy, xz, yy, yz, zz order, integrated weight, RGB, component and up to four pairs of source flux and optical depth. The [adapter](atlas.mjs) appends a width, four XYZ controls and a weight gradient. `kernel=classic` isolates ellipsoids. `kernel=point` preserves trace and makes them isotropic. `kernel=bezier` uses the study's configured mix, coupling and gradient. A spline made of cubic Bézier spans can supply one record per span. Expansion uses 3, 6 or 12 moment-matched pieces per span. Varying width and rational spline weights require a separate conversion. Dark nebulae share a fixed emitting background across both paths.

For Ray, keep graph decisions, stable seeds, reusable descriptions and poses separate from expansion. Preserve physical units and an explicit local origin. Multiply centres by the unit scale and covariance by its square. The atlas uses normalized scene coordinates with scale in each catalogue. See [the field format](../atlas/). Ray's packed draw format is a downstream concern. For a Gaussian falloff g, surface alpha is opacity × g and cloud alpha is 1 − exp(−τg). Skip zero-depth clouds. Ray's centre.w convention for clouds is 1 + τ. An integrated study weight by itself is neither opacity nor τ. Projection, units, support and the material model determine that conversion. The comparisons here run outside Ray.
