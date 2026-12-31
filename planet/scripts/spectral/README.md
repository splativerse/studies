# Does pressure projection help the clouds?

[Interactive lab](https://splativerse.github.io/studies/planet/dist/planet.html#pole) · [All runs](measure.json) · [Projection](../../../atmos/src/projection.js)

![Matched atmospheric renders and amplified differences for two planets](../../examples/flow-spike.jpg)

At seed 1729 and tick 64, look just below the centre of the Earth-like globe. The projected run opens a gap in the cloud band over the coast. In the Jupiter-like run the oval and belts persist. Much of their appearance comes from prescribed jets, storm forcing and the high-frequency belt renderer shared by all three runs. The differences are concentrated in smaller streaks. Try **Fronts & lift** to look through the colour treatment.

| World | Wind treatment | Cloudy sites | Switched clear ↔ cloudy | Changed type while cloudy | RMS convergence (10⁻⁶ s⁻¹) | ms/tick |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Earth-like | Burgers | 257 | — | — | 9.98 | 3.79 |
| | Filtered | 261 | 16 | 37 | 9.60 | 5.27 |
| | Projected | 237 | 134 | 78 | 0.20 | 5.20 |
| Jupiter-like | Burgers | 373 | — | — | 4.30 | 4.61 |
| | Filtered | 364 | 45 | 60 | 3.07 | 6.16 |
| | Projected | 379 | 74 | 104 | 0.14 | 6.12 |

Changes above are relative to Burgers. Comparing **Filtered → projected** isolates the effect of dropping the divergent wind with equal smoothing. That switched occupancy at 138 Earth-like and 65 Jupiter-like sites. These are paired counts over 512 fixed directions, independent of the camera. The renderer estimates continuous cover separately from the parcel solver. The difference image shows four times the mean absolute change across the three rendered colour channels, clipped at white.

Across seeds 1729, 42 and 509 and ticks 64, 72 and 1,000,000 the Earth-like occupancy changes relative to Burgers ranged from 131 to 182 sites. On the giant they ranged from 60 to 83. Cloud totals can move in either direction. These results describe two illustrative parameter sets. They do not establish a gain in physical realism.

## What the spike changes

Both worlds use Planet Lab's B side. The Earth-like case starts from Mixed coast with trades, paired storms, 70% target liquid coverage, 15 °C reference temperature, 9.81 m/s² gravity and 1,013 hPa. The giant uses Narrow jets. The two cameras are at longitude 0°, latitude 10° and 0° respectively. Each comparison shares the terrain, forcing, tracers at initialization, time windows, cloud seeds, exposure and cameras.

The baseline is [Atmos](../../../atmos/src/flow.js). In the other runs an optional velocity operator acts on the initial wind and after every semi-Lagrangian step, including spin-up. Heat and moisture continue to travel with the resulting wind. The pressure step is an incompressible surface Navier–Stokes approximation. There is no vertical momentum solve, pressure-derived cloud lift or multilayer mass balance.

The operator runs a longitude FFT on each ring of the 128 × 65 grid. It resolves latitude with vector spherical harmonics through degree 32 using Clenshaw–Curtis weights. Both spectral runs apply a per-step damping factor exp(−0.00012 × (ℓ(ℓ + 1) − 2)), preserving rigid rotation. The filter control reconstructs both gradient and rotated-gradient modes. The pressure projection keeps only the latter. A small residual convergence remains when Atmos takes finite differences of the interpolated grid. The solver keeps the usual thermal, humidity and terrain contributions to cloud lift.

Timings measure the JavaScript wind field alone on a Ryzen 9 9950X3D, Node 26.14.0. The table gives the median of five 24-tick playback averages after warmup, with method order rotated. Cold seeks to tick 64 are recorded separately. Neither includes construction, cloud evaluation, rendering or GPU work.

## Reproduce from the repository root

With the usual Atmos and Planet Lab dependencies installed, run

```sh
node --test atmos/test/projection.test.js
node planet/scripts/spectral/compare.js out/spectral
node planet/scripts/spectral/viewer.js out/spectral
```

Open `planet/dist/flow-spike.html` directly. The file embeds the two fixed snapshots for each treatment and the measurements. The comparison pins the catalogue controls to zero and applies each treatment separately. [Planet Lab](../../STUDY.md#ventus-circulation) uses partial projection and a shorter interactive trace.

## Can we see the polar vortices?

[Interactive north pole](https://splativerse.github.io/studies/planet/dist/planet.html#pole) · [Tracer implementation](../../../atmos/src/eddies.js)

![North polar view and mixed coast with the original and experimental cloud treatments](../../examples/polar-spike.jpg)

Use **Original clouds** and **Wind with eddies** to compare the wind solvers at fixed cloud treatment. The last two columns in each use identical filtering. The giant's camera looks down the north axis at 1.62×. The Earth-like camera matches the first study. Click anywhere to magnify that location in all three images.

The degree-32 projection by itself leaves a broad polar ring. The distinct spirals come from local rotation acting on a tracer. To check this, choose **Add eddies to Burgers** or **Add eddies to projected wind**. Both runs in the last pair trace the same noise upstream through a frozen wind snapshot. Only the last column adds tangential currents around the existing storm tracks, polar centres and 5,400 smaller seeded eddies. A spatial index limits the number sampled at each point. The giant uses 14 midpoint steps and blends the tracer into the polar decks. The rocky world uses seven steps globally.

The tracer changes local humidity and lift ahead of cloud selection, plus belt pigment on the giant. It leaves the coarse wind, heat and moisture grids alone. These are prescribed curls. The experiment does not demonstrate spontaneous vortex formation or long-term vortex survival. On the Earth-like example the strongest visible effect of projection is the redistribution of cloud cover. Fine curls are less obvious than on the giant.

Rebuild the static viewer from the two parameter sets in `measure.json` with these commands.

```sh
node --test --test-isolation=none atmos/test/projection.test.js planet/test/eddies.test.js
node planet/scripts/spectral/polar.js out/polar 768
node planet/scripts/spectral/polar-viewer.js out/polar
```

Open `planet/dist/polar-spike.html` after generation. The generator logs single-run CPU times in milliseconds for construction plus seek and for rendering separately. The `counts.json` file records global parcel comparisons. The viewer uses precomputed images and performs no simulation while zooming.
