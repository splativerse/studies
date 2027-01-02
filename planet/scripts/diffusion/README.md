# Terrain Diffusion on the Planet Lab cube

[Generate another planet](#run-locally) · [GGUF and precision tests](MODELS.md) · [Training from DEMs](MODELS.md#training-from-elevation-data)

## Plates and drainage

Use the [plate reconstruction](../../TILES.md#plates-and-erosion) as the conditioning terrain by passing `plates` to both guide builders below. Keep the outputs in a separate directory. Open `planet.html` and select **Orbis vs plates** for the same terrain seed, target water area, lighting and height palette. **Plates & erosion** pairs the motion field with the resulting erosion and deposition. Drag either globe to follow a belt or basin around the planet.

![Closing and spreading boundaries at left and the resulting drainage and sediment transport at right](../../examples/plate-drainage.png)

Orange marks convergence, cyan marks spreading. On the right, rust denotes net erosion and gold denotes net deposition. The blue curves trace post-erosion routes with at least 40,000 km² contributing land area. Select **Rivers** or open `planet.html#rivers` to review both hemispheres. Teal marks inland water and sand marks exposed beds. These come from the [runtime surface guide](../../TILES.md#runtime-surface-fields) on the procedural terrain. The separate 90 m shelf experiment below still uses its own patch grid. The model does not predict river width or discharge.

On Snow line seed 27, the final water area is 43.5% against a 44% target. The six-face guide changes land elevation by 35 m on average in absolute terms while retaining the plate coastline. The unblended coarse predictions differed by up to 865 m along the sampled face boundaries. The blended results agreed at all 756 edge samples and eight corners.

![The mountain coast with potential channels and the 20% shelf adjustment](../../examples/plate-coast.png)

**Study sites** opens the new mountain coast and the +Y/+X crossing. At 20% influence, 733 and 1,380 of 197,505 samples respectively switched between land and sea relative to raw. Both windows had exact agreement on shared edges and parent vertices. Changing the crop before inference changed overlapping samples by up to 0.096 m and 0.118 m respectively. Keep the original prediction footprint for streaming. The two local 90 m grids remain separate from the planetary mask and weather.

## Snow line from orbit

The following reference measurements use the original Orbis geography.

![Two opposite hemispheres of Snow line at tick 64](../../examples/planet.png)

Open `planet.html` after the local build below. Drag either hemisphere or use the arrow keys. **Study sites** puts links to the two regional drainage experiments at their centres. The pins are enlarged for visibility. Each 77–78 km window spans about four pixels at the centre of a 665-pixel globe.

**Compare terrain** lines up the original Planet Lab surface and the six-face coarse guide with procedural detail. Toggle off **Clouds** and **Snow & ice** to see the terrain. Both sides use the same climate snapshot, exaggerated hillshade and Orbis coastline. Across the 3,072 × 1,536 preview samples, water covers 44.3% of the sphere and the mean absolute elevation change on land is 112 m, weighted by surface area. The stepped southern sea-ice edge is visible with clouds off.

**Coarse model** draws sea level directly from the blended coarse elevations with neutral land colours. For Snow line this changes the land or sea classification of just 1.8% of the planet by area. [Orbis](../../../orbis/src/world.js) thresholds four scales of noise to place continents. The [input to the coarse model](cube-guide.js) already includes those shapes. The result tests regional relief within an existing geography. A test of continental structure would need to change that input.

The globe samples are about 13 km apart at the equator. Only the two linked regions have 90 m predictions and local drainage adjustments.

## Regional views

The comparison opens on **Drainage blend** at **20% shelf influence**. The left map shows the raw [90 m model](https://huggingface.co/xandergos/terrain-diffusion-90m) conditioned on **Snow line**. The right map applies one fifth of the local shelf adjustment, up to 6 m. Move the pointer to compare heights. Set **Shelf influence** to zero to recover the raw result. Toggle **Potential channels** to remove the overlay.

![Potential drainage at left and shelf blend at right, across the cube seam](../../examples/drainage.png)

## How the blend works

[Local drainage](drainage.js) uses the same priority flood as the global basin guide with eight neighbours on a fixed 1,024 × 1,024 prediction. It accumulates nominal 90 m cell areas and considers water connected to the patch perimeter at sea level. Depressions can overflow. Routes leaving the patch on land have unknown destinations. The blue lines indicate potential flow paths before the shelf adjustment. Actual runoff, river discharge and sediment transport remain unmodeled.

At outlets draining at least 2 km², shallow water and large catchments favour broader fans. The mean depth of nearby water and its direction guide the extent and orientation. A seeded variation breaks up the edges. The target is halfway between the original Planet Lab height and **Keep coast**. A tapered adjustment of at most 30 m moves the raw surface toward this target. Outside these fans the raw model retains control, apart from the outer transition strip. A narrow path along each underwater receiver chain limits infill. This check applies to grid centres on the source raster. Resampling can lose narrow channels.

The viewer interpolates between the raw and full-strength grids. Each window contains 197,505 samples. Counts below measure how many switch between land and sea relative to raw.

| Window | 20% influence | 100% influence | Candidate outlets on full patch |
| --- | ---: | ---: | ---: |
| Island coast | 455 | 1,428 | 43 |
| Cube seam | 3,410 | 8,233 | 64 |

All candidate outlets had a path to the edge through water in the protected source grids. Neither patch had any disagreement at shared tile edges or coincident parent vertices. Each region uses one fixed prediction. Catchments crossing the outside of that prediction remain incomplete.

## Other views

The remaining modes show the original terrain on the left at the same scale as the comparison on the right.

![Branches, headlands and offshore islands at the original coast site](../../examples/diffusion.png)

- **Raw 90 m** lets the signed elevation define both land and sea. The 78 km coast window has more convincing tributaries, headlands and offshore islands. Of 197,505 grid vertices, 22,006 switch sides of the waterline. A host adopting this option should derive the Standpoint shoreline, liquid mask, drainage, climate boundary and placements from the new terrain revision. This test leaves the global weather simulation alone.
- **Keep coast** subtracts a local average from the learned heights and applies the remaining detail above the Orbis waterline. All original wet samples stay wet. The smooth coast and the abrupt start of the hills reveal the cost of this constraint.
- **Coarse + procedural** runs only the coarse network for six overlapping faces. JavaScript samples its regional elevation and lower-tail height to guide seeded local relief. The 768 KiB guide covers the globe. This version keeps the original shoreline and lacks the branching valleys of the full model. Choose **Local patch** to match the other views. **Region** covers about 16 times the width of the coast example.

The fixed climate inputs isolate terrain generation. Temperature starts at 12 °C and falls 6 °C per km of positive elevation. The other inputs are 5 °C temperature deviation, 1,100 mm annual precipitation and 40% precipitation variation. They are illustrative model inputs. No weather tick drives terrain identity.

## Cube boundaries

The full model generates one 1,024 × 1,024 height field per local experiment. Each coarse input covers 256 × 256 output pixels. For the **seam** case the local tangent plane straddles +Y and +X. Independent tile requests from either face project their unit directions onto that one field. A transition strip at the perimeter returns to the original terrain. **Mark seam** shows the chart boundary. This proves a local crossing. Streaming a whole planet still needs a rule for ownership and overlap between independently generated full-resolution regions.

![Shared 90 m patch sampled across the gold +Y and +X boundary](../../examples/diffusion-seam.png)

In this 77 km view the raw model changed the land or sea classification at 24,599 of 197,505 vertices. The 48 child tiles and 12 parents had zero shared-edge and inherited height error. All displayed samples lie at least 84 pixels from the raster perimeter, clear of the transition strip.

The global coarse experiment resamples the original body across the edges of each chart. Each face retains two float32 channels over 112 × 112 cells plus eight cells of overlap on each side. This deliberately stretches a native 23.04 km coarse cell to about 89 km at the centre of a face. At sampling time every chart covering a direction contributes a smoothly weighted cubic interpolation. Procedural detail uses the same 3D direction at every level.

On seed 27, independent predictions differed by up to 764.7 m on the sampled boundaries. After blending, all 756 non-corner edge samples and eight corners agreed exactly. The largest difference between one-sided guide slopes over a metre was below 0.000001 m/m. These checks cover height data. Mesh stitching, normals and lighting in Ray remain untested.

## Run locally

The public page carries one [offline coast example](#offline-browser-preview). The local runner can predict new terrain for any saved Planet Lab surface with ground tiles. It uses [Splativerse's fork](https://github.com/splativerse/terrain-diffusion/tree/e8dcb4b1a834ab2f6b1a6f5256ed7c9f2f3e8230) and the [90 m checkpoint](https://huggingface.co/xandergos/terrain-diffusion-90m/tree/2bb1a93141140040091d44f0770d4ba22c8cf145). The fork supplies the Python implementation. Hugging Face supplies the weights. Keep both revisions with your experiment. No weights are bundled in Studies.

### Set up once

Run from the Studies root on Linux with Git, Node 22+, npm and uv. The [setup script](setup.sh) clones the pinned fork under `out/diffusion/terrain-diffusion`, creates a Python 3.12 CPU environment and packs the three checkpoint networks into a single F32 GGUF. Allow several GB for the environment, downloads and converted files. If the checkpoint is already local, pass its directory as the script's only argument to skip the model download. Setup preserves an existing GGUF.

```sh
npm ci --prefix planet
planet/scripts/diffusion/setup.sh
```

### Generate a new planet

```sh
D=planet/scripts/diffusion
node "$D/run.js" --input planet/examples/plates.json --land-seed 73 --out out/plates-73 --site coast
node "$D/run.js" --input planet/examples/plates.json --land-seed 74 --out out/plates-74
```

Open `out/plates-73/coast.html` directly. The comparisons use the same planet, site and units. The second command generates and checks only the six coarse faces. Each request needs a new output directory under an existing parent. All inference runs locally with the Hugging Face network disabled. To try another weight set, add `--model path/to/model.gguf` or pass a local checkpoint directory.

- **Choose the ground.** A Planet Lab save contains a world preset and its resolved controls. The runner uses its `landSeed` unless overridden. The weather seed, clock and view are separate. The original save stays intact. The runner sets `detailPct` to zero in its copy so the baked Snow line texture cannot condition a fresh prediction. Gas giants have no ground tiles.
- **Choose a place.** Open Geologist, centre the tiles on the feature and use **Save planet**. Pass that JSON with `--site saved`. The runner centres a tangent chart on the selected tile window and chooses the subdivision level from the body radius. The local grid always spans 1,024 × 90 m. The named `coast`, `ridge` and `seam` addresses are fixed reference locations. A different seed can put the same address inland or underwater.
- **Keep the outputs together.** `planet.json` records the normalized inputs. `cube.json` contains the sampled conditioning terrain, and `cube.f32` holds two channels per face. Each requested site adds its own JSON, float32 elevation raster and self-contained HTML. Use the JSON and binary as a pair. A terrain ID catches mismatched guides, but a headerless binary alone cannot identify its planet.
- **Replay.** Pass the generated `planet.json` as input with the same site, code revisions, weights and Python environment. Compare the two runs with `cmp` on the binary outputs. The guide builders and samplers operate independently of the browser. The local comparison leaves the public example and live weather untouched.

You can also capture a site using the [shared CLI](../../../cli/README.md). The first command saves the normal browser selection. The second runs the model.

```sh
./study planet --preset "Active crust" --set landSeed=73 --press detail --view geologist --json out/selected.json
node planet/scripts/diffusion/run.js --input out/selected.json --site saved --out out/selected-90m
```

### Reproduce the reference globes

After setup use `G=orbis` for the original sites or `G=plates` for the reconstructed planet. These low-level commands also accept a Planet Lab save in place of the geology argument to the guide builders. Use separate directories for different planets.

```sh
D=planet/scripts/diffusion
W=out/diffusion
P="$W/venv/bin/python"
M="$W/terrain-90m.gguf"
export HF_HUB_OFFLINE=1 OPENBLAS_NUM_THREADS=1
G=plates
O="$W/$G"
mkdir -p "$O"
node "$D/cube-guide.js" "$O/cube.json" "$G"
"$P" "$D/cube.py" "$M" "$O/cube.json" "$O/cube.f32"
node "$D/check-cube.js" "$O/cube.json" "$O/cube.f32"
for site in coast seam
do
  node "$D/guide.js" "$site" "$O/$site.json" "$G"
  "$P" "$D/generate.py" "$M" "$O/$site.json" "$O/$site.f32"
  node "$D/compare.js" "$O/$site.json" "$O/$site.f32" "$O/cube.json" "$O/cube.f32" "$O/$site.html"
done
node "$D/planet.js" "$O/cube.json" "$O/cube.f32" "$O/planet.html" "$O/coast.json" "$O/seam.json"
```

The globe builder only needs the six-face output and the two site descriptions. The offline viewer embeds its samples and links to each site's sibling HTML file for local inspection. Keep these three pages together.

Keep each binary with its corresponding guide JSON. Rebuild the HTML without repeating inference when changing JavaScript. The optional fourth argument `guides` to `generate.py` writes just the two intermediate elevation grids for inspection.

The six-face guide took 69–71 s on a Ryzen 9 9950X3D CPU using two Torch threads. The full coast patch took 147–203 s with eight threads under varying load. Both fixed requests reproduced byte for byte in fresh processes here. Querying a different-sized crop of the coast through the same pipeline changed overlapping heights by up to 2.75 cm. The full seam example took 111 s and its smaller crop differed by up to 0.505 m. Cache a fixed footprint and sample that field for repeatable tiles. Timing excludes environment setup, model download and browser work. These figures cover the CPU path.

For GPU inference, use a compatible Torch and torchvision environment with ROCm or CUDA. Append `cuda` to the three arguments of `cube.py`, or `full cuda` to the three arguments of `generate.py`. Both default to CPU. Torch calls both GPU backends `cuda`. GGUF weights are expanded to float32. Keep each backend and runtime in a separate cache and compare whole fixed fields before adopting a new backend. Small numerical differences can change shoreline decisions.

## Offline browser preview

[Open the coast in Geologist](https://splativerse.github.io/studies/planet/dist/planet.html#diffusion). The standalone page embeds one fixed Snow line plate prediction, 1,024 samples per side at 90 m spacing. JavaScript decodes the signed 16-bit heights in 5 cm increments on first use. It samples the same grid at every zoom and blends back to procedural relief near the boundary. Finer zoom interpolates the stored heights. The browser needs neither model weights nor an inference server.

At 0% shelf influence the drainage blend returns raw relief. At 100% it applies the full estuary adjustment. The local prediction affects tile relief. The planet's weather, global shoreline and geological process layers still use the procedural planet. A different terrain identity disables the prediction.

After generating the plate coast above, rebuild the embedded example from the repository root with the matching guide and elevation file.

```sh
node planet/scripts/diffusion/bake.js out/diffusion/plates/coast.json out/diffusion/plates/coast.f32 planet/examples/coast-90m.json
npm run build --prefix planet
```
