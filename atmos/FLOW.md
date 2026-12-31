# Planetary flow

For terrain, currents, giant planets and coupled cloud layers, open [Planet Lab](https://splativerse.github.io/studies/planet/dist/planet.html). The [field notes](../planet/STUDY.md) document the grid and Atmos volume handoff.

[Open the comparison](https://splativerse.github.io/studies/atmos/dist/flow.html) · [Measured run](examples/flow/bench.json) · [Rust sampler](modules/flow.rs)

Can a coarse planetary field decide **where** a cloud appears and **which** cloud grows there? Compare the two globes with seed 1729 at tick 64. Click a front, switch to **Fronts & lift**, then press **Play**. Follow the same site in both models. Save a cloudy site and open its JSON in [Atmos](https://splativerse.github.io/studies/atmos/dist/atmos.html) to inspect a 96³ extinction field.

![Two planetary flow models and their different clouds at site 152](examples/flow/pair.png)

## What changed

At tick 64, 191 of 512 sites were cloudy in the analytic model and 194 in the fluid model. The similar totals hide a large spatial change. **209 sites** switched between clear and cloudy. Of the 88 sites cloudy in both, **43 changed type**. Both runs used the same site coordinates, cloud seeds, local noise generator and [Atmos column](src/parcel.js).

| Site 152, cloud seed 608560534 | Analytic | Forced fluid |
| --- | ---: | ---: |
| Temperature | 18.5 °C | 23.1 °C |
| Relative humidity | 79% | 77% |
| Lift | 1.29 km | 1.58 km |
| Shear | 6.3 m/s/km | 3.2 m/s/km |
| Condensed depth | 0.81 km | 6.22 km |
| Formation | [Forced layer](examples/flow/analytic-site-152.json) | [Buoyant tower](examples/flow/fluid-site-152.json) |
| Local volume at equal scale | ![Low forced layer](examples/flow/analytic-site-152.png) | ![Tall buoyant cloud](examples/flow/fluid-site-152.png) |

The visual targets were the curved leading edge and separated streams at 5–10 seconds and the streaks around a larger circulation at 15–18 seconds in the supplied clip. The fluid version bends and stretches the fronts more strongly. The overview estimates fractional cover from the difference between lift and a dew-point estimate of cloud base. The tower overlay shows potential. Only the site counts, types, recipes and close views use the full column calculation. The blue sphere is a viewing surface.

## Reproduce from the Studies root

```sh
npm ci --prefix atmos
node atmos/scripts/flow.js --seed 1729 --tick 64 --site 152 --out out/flow --bench
node atmos/scripts/flow.js --seed 1729 --tick 2047 --out out/late
node atmos/scripts/flow.js --seed 42 --tick 1000000 --longitude 110 --out out/far
node atmos/scripts/flow.js --seed 509 --tick 1000000 --projectionPct 14 --eddyPct 62 --out out/eddies
node atmos/scripts/flow.js --humidity 0 --out out/dry
node atmos/scripts/flow.js --pressure 0 --out out/vacuum
npm test --prefix atmos
npm run build --prefix atmos
```

Use a separate output directory per run. Each mode writes a PNG globe, field metadata, raw field and site table. The default probe is site 152. Explicit `--site 0..511` adds a matched-scale local volume render for each cloudy outcome. A clear site has no recipe or volume. The CLI runs in Node without Chromium or Vulkan. The built viewer opens offline.

- The clock accepts unsigned 32-bit integer ticks of three hours. The seed is also an unsigned 32-bit integer. Longitude in degrees and image size (96–1536 pixels) only change the preview.
- Humidity is a baseline in percent. Temperature is a baseline in °C from −5 to 38. Pressure is 500–2,000 hPa, or exactly zero for no atmosphere. Lift and shear are multipliers from 0 to 2. Keep the same seed when comparing controls.
- Both zero humidity and vacuum gave 512 clear sites in each model. Vacuum skips the solver and returns a zero field. Zero lift also gave clear air. With otherwise default fluid settings at tick 64, lowering temperature to 10 °C reduced towers from 50 to 7. Removing shear increased them to 114.

## How the experiment works

[Flow](src/flow.js) uses 128 longitudes and 65 latitude rows on a sphere of radius 6,371 km. A meandering jet and fourteen seeded rotating, converging systems continuously supply motion. Air masses and moisture sources move in a Cartesian frame. The analytic model evaluates that equilibrium directly at the requested tick.

The fluid model uses damped, forced Burgers advection on the sphere. Each step traces a departure direction, interpolates velocity, temperature contrast and moisture, projects the transported velocity back onto the tangent plane and relaxes each channel toward the current forcing. Heat contrast retains 97.9% and moisture retains 96% of the transported value each tick. Stronger wind forcing maintains circulation. Tangent-plane differences measure horizontal convergence and thermal gradients. The front signal favors steep gradients where hot and cold air meet.

The optional [pressure projection](src/projection.js) uses an FFT along longitude and vector spherical harmonics through degree 32 in latitude. It retains damped rotational modes and removes the gradient modes. `projectionPct` blends that result into the initial velocity and each subsequent fluid step. Zero bypasses it. At 100% a small residual divergence remains under finite differences. The analytic field stays unchanged. Temperature and moisture travel with the modified fluid velocity.

[Fine eddies](src/eddies.js) use a frozen wind snapshot plus bounded local rotation around the storm tracks and 5,400 smaller seeded vortices. The interactive tracer takes four steps on surface worlds and eight on giant decks, reusing each coarse sample at the midpoint. `eddyPct` blends the upstream detail into moisture and ascent before parcel selection. This is prescribed rotation without feedback into the wind grid. Zero bypasses the tracer. Both controls default to zero in standalone Atmos for the comparison below.

[Weather](src/weather.js) couples convergence, frontal gradients and moist warm air to lift. The model diagnoses shear from wind and frontal strength. Warmth and shear affect the lapse rate, inversion height and width. Four bands of seeded 3D noise modulate local moisture and ascent before saturation is evaluated. This restores small-scale variation lost to coarse advection. Local relative humidity below 35% is outside the Atmos water control range and is treated as clear. The remaining sites use the regular parcel solver and cloud generator.

**Limits.** This is an illustrative forced system with replenished tracers, prescribed pressure systems and a simplified shear response. It has no mass or energy conservation guarantee, vertical pressure solve, precipitation feedback, ocean or land interaction, or measured skill against observations. The fine detail is procedural. The experiment follows one Earth-sized water atmosphere. Individual cloud lifetimes are outside this version.

[Planet Lab](../planet/STUDY.md#wind-belts-and-persistent-storms) also uses this solver for trade winds, variable-speed latitude rings and persistent ovals. The default Atmos run retains its original forcing. Lowering `vortexCore` from 1 moves the peak wind inward subject to a grid resolution limit. Curved departure paths use four midpoint steps. `stormTracks(field.settings, tick)` evaluates the same centres directly at integer or fractional time. A persistent oval changes the wind outside its visible rim. The finer hurricane profile is applied separately in Planet Lab at the parcel scale.

## Time, cost and stability

Each 24-tick window starts with 16 steps of prehistory. The previous and current states blend smoothly over eight ticks. While the current window runs, the next one warms alongside it. One sequential update advances at most two states. An arbitrary seek requires at most 70 advection steps, independent of planet age. The model intentionally forgets older disturbances. A restart needs the version, parameters, seed, mode and tick. The exported diagnostics alone cannot restart advection. The tests compare the resulting Float32 arrays exactly on the same runtime, including reverse seeks, window boundaries and interleaved analytic requests.

Local Node v26.14.0, Ryzen 9 9950X3D. These are CPU wall times for a single run. No Ray, GPU or file I/O is included in the timed stages. `--bench` measures 2,047 sequential updates and ten fresh seeks near tick one million after two warmups. The latter also measure the optional column and preview stages separately.

| Stage | Analytic | Forced fluid |
| --- | ---: | ---: |
| Field update, median / p95 | 2.62 / 2.98 ms | 3.32 / 4.02 ms |
| Fresh seek, median | 2.77 ms | 66.94 ms |
| 512 sites, median | 10.66 ms | 9.19 ms |
| 320 px CPU globe, median | 23.39 ms | 22.99 ms |

The run spans 2,048 ticks, or 256 simulated days. Every eighth tick the benchmark measures the area-weighted RMS front signal **before** procedural detail, and RMS cover difference across pairs separated by 0.012 radians of longitude. These track large and small scales separately. Comparing the first and final 256-tick blocks gives the following means.

| Measure | Analytic | Forced fluid |
| --- | ---: | ---: |
| Front strength | 0.192 → 0.193 | 0.229 → 0.219 |
| Fine cover difference | 0.249 → 0.252 | 0.270 → 0.269 |
| Mean cover | 0.264 → 0.255 | 0.275 → 0.250 |

At the fluid window boundaries the median grid-wide absolute change in the front signal was 0.0151 versus 0.0195 on other ticks. This checks for a reset spike. The metrics do not prove that any single filament survives indefinitely.

![Forced fluid at tick 2047 with curled fronts and gaps between cloud bands](examples/flow/fluid-2047.png)

## Fast-forward and orbital changes

While scrubbing, coalesce superseded requests. For a settled time jump, compute the destination ephemeris, seek the weather field once, then rebuild visible cloud volumes and their lighting from that same time. Publish them together so a late worker cannot put old shadows on new clouds. A change to lighting alone can reuse the extinction field under the current fixed climate. If orbital forcing changes temperature or humidity, regenerate the weather too. A time-dependent climate model would also need the forcing history for the bounded warmup interval.

Run `node atmos/scripts/flow-jump.js` to jump from tick 64 to 1,000,064 and back. Site 152 changed from a tower to a shallow layer. The destination took 24 advection steps. Across ten trials after three warmups the median was 35.28 ms for the weather field, 0.15 ms for one site, 111.17 ms for one 96³ volume and 19.00 ms to light it. The median end-to-end time was 165.82 ms. Separate medians need not sum. Changing the supplied sun elevation from 12° to 64° on that volume changed the extinction-weighted direct transmittance by 0.344 on average. Returning to tick 64 reproduced the original field byte for byte.

These are local daylight angles supplied to the existing Atmos lighting calculation. The experiment has no orbital integrator, dynamic solar heating, night-side light transport or full-planet Ray light pass. The globe uses fixed preview shading. A full lighting refresh belongs in the engine's jump budget.

## Modules handoff

Choose one mode per planet and include it in the weather cache key. Analytic sampling suits random access. The fluid model is promising for sustained observation if a worker keeps both histories warm. Update at weather ticks, sample only active sites and interpolate for display. Switching modes in view would move many clouds. An engine transition would need an explicit blend.

1. Read `fluid.json` or `analytic.json`. Check format `atmos-flow`, version 1, dimensions, channel list, mode, seed and tick. The matching `.f32` contains 299,520 bytes. Read little-endian Float32, indexed by `((j * 128 + i) * 9 + channel)`.
2. The nine channels are Cartesian tangent wind XYZ in m/s, temperature °C, relative humidity %, convergence in s⁻¹ (positive inward), lift km, shear m/s/km and dimensionless front strength. Pressure is in the metadata. Check for vacuum before constructing an Atmos column.
3. North is +Y. Longitude increases from +X toward +Z. Column i is i × 360/128 degrees. Row j is −90 + j × 180/64 degrees. Wrap longitude, keep both pole rows, bilinearly sample and project wind onto the local tangent plane. Use [the Rust sampler](modules/flow.rs) or [JavaScript sample](src/flow.js). The metadata includes a direction and expected nine-channel result.
4. For exact example formations, read the corresponding `-sites.json`. It records all 512 fixed directions, local corrections, seeds, type, base and top in metres, optical depth and any Atmos recipe. Use planet identity plus site index as a stable key, including during clear intervals. A cloud seed controls shape. A site identifies a geographic opportunity. Modules owns world placement and persistent identity.
5. The Rust example samples a generated snapshot. A native simulation needs a port of the forcing, step and local detail functions, or periodic snapshots from a producer. The field does not contain extinction volumes or render-ready splats. A selected site can drive the existing [Atmos volume and Gaussian path](BODIES.md).

```sh
rustc --edition=2021 atmos/modules/probe.rs -o out/flow/probe
out/flow/probe out/flow/fluid.f32 0.8528438997205986 0.404296875 0.3304562294383265
```

For the default example, 38 directions per model including both poles and both sides of the longitude seam matched JavaScript to within 1.2 × 10⁻¹³ absolute error on the same field bytes. This tests interpolation and units, with no cross-language simulation parity claim.
