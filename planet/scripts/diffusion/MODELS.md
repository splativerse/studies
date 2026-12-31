# Terrain models for Planet Lab

[Run a prediction](README.md#run-locally) · [Splativerse fork](https://github.com/splativerse/terrain-diffusion/tree/e8dcb4b1a834ab2f6b1a6f5256ed7c9f2f3e8230) · [90 m weights](https://huggingface.co/xandergos/terrain-diffusion-90m/tree/2bb1a93141140040091d44f0770d4ba22c8cf145)

## What a seed changes

1. **Studies builds the ground.** A planet save resolves the body radius, geology, land seed, water coverage and landform controls. The terrain sampler returns signed metres for a direction on the sphere. We disable the browser's remixed relief during inference.
2. **Studies samples a guide.** For a globe, six overlapping charts provide 160 × 160 elevations each. For a local prediction, a 192 × 192 context grid surrounds the chosen window. The Python adapter derives temperature from height and supplies three [fixed climate fields](README.md#other-views). The model receives five channels. A terrain seed and the site determine the inputs independently of time and tile request order.
3. **The fork runs inference.** The [pipeline](https://github.com/splativerse/terrain-diffusion/blob/e8dcb4b1a834ab2f6b1a6f5256ed7c9f2f3e8230/terrain_diffusion/inference/world_pipeline.py) uses the coarse network to predict regional elevation and a lower elevation percentile. In the globe experiment only this network runs, with seed `landSeed + face`. The local path independently runs the coarse network, latent base model and decoder with `landSeed`. It produces a square of 1,024 × 1,024 elevations at nominal 90 m spacing. It does not magnify the stretched globe raster.
4. **Studies samples the result.** The globe blends overlapping charts in body coordinates. A local test shares one prediction between all intersecting tiles, then fades it into the procedural terrain at its perimeter. The comparison checks inherited vertices and common edges. There is no global stitching scheme for adjacent independent 90 m predictions yet.

Keep the planet save, site, guide, exact model and code versions together. Two seeds can share the weights. Two zoom levels can share one prediction. A new planet needs new predictions. Changing the inference footprint can change even the overlapping samples. Reuse the original footprint when testing subdivision.

## Weight storage and precision

[weights.py](weights.py) packs the pipeline config, three network configs and the namespaced tensors into one GGUF with architecture `studies.terrain.v1`. This is a Studies format. The fork's PyTorch networks execute the model. The adapter reads a local GGUF or the original SafeTensors directory. It rejects incompatible architectures and checks the requested networks' tensor keys and shapes. The globe path only instantiates the coarse network.

**F32** is the reference. All 399 tensors round-tripped exactly in the local checkpoint test. Seed 27's six-face F32 prediction matched the previous SafeTensors run byte for byte. **Q8_0** and **Q4_0** pack eligible matrix rows and convolution kernels in blocks of 32. Scalars, vectors and rows with partial blocks retain F32. The loader reconstructs float32 weights before inference. These tests measure file size and prediction changes. They establish no reduction in inference memory or time.

After [setup](README.md#set-up-once), use the original checkpoint directory as the source for both conversions. If you supplied a different directory to setup, substitute it for `$W/model`. Pick fresh output names.

```sh
D=planet/scripts/diffusion
W=out/diffusion
P="$W/venv/bin/python"
"$P" "$D/check-weights.py" "$W/model" "$W/terrain-90m.gguf"
"$P" "$D/weights.py" "$W/model" "$W/terrain-q8.gguf" --precision Q8_0
"$P" "$D/weights.py" "$W/model" "$W/terrain-q4.gguf" --precision Q4_0
node "$D/run.js" --input planet/examples/plates.json --land-seed 73 --site coast --out "$W/reference"
for q in q8 q4
do
  "$P" "$D/cube.py" "$W/terrain-$q.gguf" "$W/reference/cube.json" "$W/cube-$q.f32"
  "$P" "$D/quality.py" cube "$W/reference/cube.f32" "$W/cube-$q.f32"
done
"$P" "$D/generate.py" "$W/terrain-q8.gguf" "$W/reference/coast.json" "$W/q8.f32"
"$P" "$D/quality.py" patch "$W/reference/coast.f32" "$W/q8.f32"
node "$D/compare.js" "$W/reference/coast.json" "$W/q8.f32" "$W/reference/cube.json" "$W/cube-q8.f32" "$W/q8.html"
```

### Judge the detail

A shifted ridge can preserve the character of a landscape. Check the texture of equal-sized windows first. Use pointwise error for applications that depend on exact positions, such as transferring a coastline to the placement system.

![Highlands, inlets and plains rendered with fixed lighting at three weight precisions](../../examples/terrain-detail.png)

The three columns use the same guides, light, scale and shading within each row. Each window spans 256 × 256 samples. Vertical exaggeration reaches 60× on the plain to expose small artifacts. The colour boundary is the zero-metre contour. No shelf adjustment, drainage overlay or synthesized fine relief enters these comparisons.

For the two land windows, **fine roughness** is the RMS difference from a Gaussian blur with a one-sample standard deviation. **Band relief** measures the RMS difference between one- and four-sample blurs. **Coherence** measures local alignment of gradients in that band from zero to one. A rise in fine roughness without alignment can mean added grain. Look for continuous branching valleys and natural ridge spacing. These diagnostics compare with F32 and provide no ground truth for geological realism.

| Window | Precision | 90th percentile slope | Fine roughness | Band relief | Coherence |
| --- | --- | ---: | ---: | ---: | ---: |
| Highlands | F32 | 22.83° | 7.13 m | 32.66 m | 0.473 |
| Highlands | Q8_0 | 22.92° | 7.16 m | 32.69 m | 0.473 |
| Highlands | Q4_0 | 20.11° | 6.94 m | 27.06 m | 0.430 |
| Low relief | F32 | 0.36° | 0.236 m | 0.289 m | 0.309 |
| Low relief | Q8_0 | 0.39° | 0.266 m | 0.294 m | 0.304 |
| Low relief | Q4_0 | 1.90° | 1.482 m | 0.945 m | 0.209 |

**Q8_0 is the better compact candidate in these windows.** The highland ridges and tributaries retain their structure. Fine roughness on the plain rises by about 13%. Q4_0 loses about 17% of the highland band relief and adds conspicuous grain on the plain, where fine roughness increases 6.3 times. The inlets change shape but remain recognizable. More regions and held-out real DEMs are needed to judge generalization.

Run the seed 73 reference commands above, then add the mountain coast and remaining candidates.

```sh
node "$D/run.js" --input planet/examples/plates.json --land-seed 27 --site coast --out "$W/mountain"
for q in q8 q4
do
  "$P" "$D/generate.py" "$W/terrain-$q.gguf" "$W/mountain/coast.json" "$W/mountain/$q.f32"
done
"$P" "$D/generate.py" "$W/terrain-q4.gguf" "$W/reference/coast.json" "$W/q4.f32"
"$P" "$D/detail.py" --coast "$W/mountain/coast.f32" "$W/mountain/q8.f32" "$W/mountain/q4.f32" \
  --plain "$W/reference/coast.f32" "$W/q8.f32" "$W/q4.f32" --plot "$W/detail.png"
```

### Six-face comparison

Snow line with plates, land seed 73. The table compares each raw coarse prediction to F32 at 75,264 interior grid points, excluding the overlap. A waterline change means one value was positive and the other was at or below zero. These samples have equal weight per cell. They are not an area estimate. The procedural shoreline stays fixed in the blended globe.

| Storage | Whole file | Mean absolute error | 95th percentile | Maximum | Waterline changes |
| --- | ---: | ---: | ---: | ---: | ---: |
| F32 | 1,085 MiB | 0 | 0 | 0 | 0 |
| Q8_0 | 288 MiB | 1.76 m | 5.17 m | 24.63 m | 2 |
| Q4_0 | 153 MiB | 63.84 m | 162.65 m | 672.09 m | 172 |

Keep F32 as the comparison target. Q8_0 merits further testing. Q4_0 altered the mean positive gap between the two elevation channels from 207.9 m to 222.9 m. That gap controls procedural relief, so the difference can propagate into finer terrain.

### Local 90 m comparison

Both runs used the same fixed address with different land seeds. Each pair compares all 1,048,576 raw grid samples before blending or shoreline preservation. Gradient error is the mean length of the difference between the two horizontal elevation gradients at 90 m spacing.

| Q8_0 vs F32 | Mean absolute error | 95th percentile | Maximum | Mean gradient error | Waterline changes |
| --- | ---: | ---: | ---: | ---: | ---: |
| Seed 27, mountain coast | 3.51 m | 8.20 m | 97.00 m | 0.00245 m/m | 2,484 (0.237%) |
| Seed 73, inland | 0.50 m | 1.18 m | 4.64 m | 0.00051 m/m | 0 |

![Seed 27, F32 and Q8_0 elevations with absolute height differences and waterline flips](../../examples/terrain-q8.png)

The coast looks similar at this scale. The cyan cluster in the right panel shows where a placement decision could change. Seed 73 has no submerged samples in the reference window. It tests low relief and tells us little about coast stability. Use Q8_0 for preview experiments and a single fixed precision for authoritative terrain and dependent placement. Validate more seeds and surface types before changing that precision.

To reproduce the figure, repeat the reference command with seed 27 and a fresh directory, then run `generate.py` on that guide with the Q8_0 weights. Pass both rasters in reference-first order to `quality.py patch` and add `--plot coast.png`. Use the original float32 raster for comparison. The bundled browser example has already been rounded to 5 cm.

## Training from elevation data

The fork includes a [full training guide](https://github.com/splativerse/terrain-diffusion/blob/e8dcb4b1a834ab2f6b1a6f5256ed7c9f2f3e8230/TRAINING.md) and [a shorter coarse-model recipe](https://github.com/splativerse/terrain-diffusion/tree/e8dcb4b1a834ab2f6b1a6f5256ed7c9f2f3e8230#retraining-the-coarse-model). Training remains an experiment to run separately from the Studies inference environment. No custom training was performed for these results.

- **Regional terrain.** The [coarse config](https://github.com/splativerse/terrain-diffusion/blob/e8dcb4b1a834ab2f6b1a6f5256ed7c9f2f3e8230/configs/diffusion_coarse/diffusion_coarse.cfg) uses ETOPO and WorldClim BIO 1, 4, 12 and 15. Its [dataset loader](https://github.com/splativerse/terrain-diffusion/blob/e8dcb4b1a834ab2f6b1a6f5256ed7c9f2f3e8230/terrain_diffusion/training/datasets/coarse_dataset.py) caches derived arrays in HDF5. Give each dataset a new cache path. Increasing `max_of_n` biases selection toward rougher above-zero terrain. Selecting named provinces needs geographic sampling or a mask. Hold out whole regions for validation.
- **Fine terrain.** The [base builder](https://github.com/splativerse/terrain-diffusion/blob/e8dcb4b1a834ab2f6b1a6f5256ed7c9f2f3e8230/util_scripts/create_base_dataset.sh) combines high-resolution DEM tiles with global elevation and climate data. The full recipe trains an autoencoder, encodes the dataset, trains and distils decoder and base models, and trains the coarse model. This route can change local crater rims or channels.
- **Check commands before training.** At this pin the [CLI](https://github.com/splativerse/terrain-diffusion/blob/e8dcb4b1a834ab2f6b1a6f5256ed7c9f2f3e8230/terrain_diffusion/__main__.py) registers `train` and selects the trainer by config. The guide's `train-ae` and `distill` commands are missing. Decoder configs live under `configs/diffusion_decoder/`. The utility scripts invoke Python 3.11. Review their overwrite flags, device settings and online logging before running them.

### How much training?

The [revised paper, section 10 and Training Speed appendix](https://arxiv.org/html/2512.08309v4) reports roughly two weeks for the full pipeline on a 3090 Ti, one week on a 5090, and about a day for base-model fine-tuning with the decoder reused. The authors report experiments fitting within 24 GB. These figures describe their setup. Studies has no local training measurements yet.

For a 16 GB device, start by testing the encoder, then benchmark a small batch of actual training steps, evaluation and checkpoint saving. Record peak memory, examples per second and time per optimizer update after warm-up. The [base config](https://github.com/splativerse/terrain-diffusion/blob/e8dcb4b1a834ab2f6b1a6f5256ed7c9f2f3e8230/configs/diffusion_base/diffusion_192-3.cfg) uses FP16 and a batch of 48. A smaller microbatch with gradient accumulation can reduce activation memory. Recalculate the step budget when changing accumulation. Check the network, optimizer and EMA copies fit as well. GGUF storage sizes do not predict training memory.

### A first experiment with regional DEMs

The paper uses MERIT elevations, ETOPO bathymetry and WorldClim. [Copernicus GLO-90 on AWS](https://registry.opendata.aws/copernicus-dem/) offers an alternative for regional sampling. It includes vegetation and buildings, and [Copernicus documents edits to water features](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM). Record source, attribution, geographic extent, datum, pixel scale and no-data masks. A 1,000 × 1,000 km area sampled every 90 m occupies roughly 494 MB as a single uncompressed float32 band. Budget separately for masks, overlaps, latents and training checkpoints.

1. Select several dry volcanic provinces and several deeply dissected ones. Match the scale and broad relief. Reserve an entire province of each type for evaluation. Group overlapping crops before splitting.
2. Keep the same Studies plate, uplift and basin fields. Predict a baseline with the stock model. Verify the [separately published encoder](https://huggingface.co/xandergos/terrain-diffusion-autoencoder) and the decoder agree on latent scale and layout using real DEM crops. The inference GGUF omits the training encoder and optimizer state.
3. Try a base-model fine-tune with the decoder fixed. First compare separate styles on identical guides. If they differ convincingly, train with a continuous process map to steer regional transitions. The existing climate inputs cannot express every geologic process. Adding conditioning channels changes training and inference together.
4. Let Studies specify where a fault, uplift belt or shield must go. Preserve the long wavelengths of that guide when adding learned detail. Use a shared body-space mask and consistent filtering across tile borders. Keep a hard constraint for features that must survive. Regional examples alone can bias appearance but cannot guarantee placement.
5. Inspect the same close-ups and slope statistics on the withheld provinces. Check valley branching, channel density and roughness at multiple scales. If every dry region acquires drainage, test extra-planetary data or a new decoder before increasing model size.

### A smaller specialist for a rocky body

Start with a lunar test. Keep impact locations, basin shapes and broad elevations in Studies. Train a small model on the **residual** between measured elevation and its low-pass version at a defined scale. Give it local relief, slope and the coarse shape. Compare a shared model with a body-type input against separate models for cratered, volcanic and eroded surfaces. A switch between specialists inside a planet needs a continuous blend and shared boundary conditions.

[NASA's SLDEM2015 description](https://pgda.gsfc.nasa.gov/products/67) covers the lunar latitude band within 60° of the equator at about 60 m spacing near the equator. The [USGS Mars inventory](https://fdp.astrogeology.usgs.gov/fdp/mars/) includes a 200 m HRSC/MOLA blend. Use actual elevation rasters, preserve the body datum, track missing coverage and resample to a common metric scale. Interpolating a 200 m product to 90 m adds no observations.

The [Earth importer](https://github.com/splativerse/terrain-diffusion/blob/e8dcb4b1a834ab2f6b1a6f5256ed7c9f2f3e8230/terrain_diffusion/data/preprocessing/elevation_dataset.py) assumes Earth coordinates, masks some negative heights and mixes in ocean depths and WorldClim. An airless basin can sit below the datum and remain dry. Replace those assumptions before training. Recompute normalization and preserve a separate validity mask. The current inference adapter expects the original five inputs and network interfaces. A residual specialist would need its own training and inference path.

Evaluate unseen regions at matched spacing. Inspect rim height and width, floor depth, slope distributions, small-scale roughness and seam continuity. Compare with the existing procedural generator at equal cost. Training solely on Studies output can compress a procedural style, but cannot independently verify that the style resembles a real body.
