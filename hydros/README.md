# Hydros

[Open Hydros](https://splativerse.github.io/studies/hydros/dist/hydros.html) in a WebGL 2 browser. The offline build includes Three.js and the generator. [Liquid atlas](https://splativerse.github.io/studies/hydros/dist/hydros.html#atlas) · [Titan lake](https://splativerse.github.io/studies/hydros/dist/hydros.html#titan) · [Lava run](https://splativerse.github.io/studies/hydros/dist/hydros.html#lava)

The default [Swell lab](https://splativerse.github.io/studies/hydros/dist/hydros.html) adds transport across a shelf, a [traveling packet](https://splativerse.github.io/studies/hydros/dist/hydros.html#packet), phase changes, precipitation import and Gaussian comparisons. Compare [sinking methane ice](https://splativerse.github.io/studies/hydros/dist/hydros.html#ice) with [floating floes](https://splativerse.github.io/studies/hydros/dist/hydros.html#floes). [Study notes](TRANSFER.md) describe the controls, equations, assumptions, exports and validation results.

Open **Field notes** for a guide to choosing a rendering method and kernel budget. The [engineering recommendations](TRANSFER.md#engineering-recommendations) include measured errors and proposed Splativerse benchmarks.

Choose a preset, press **Play**, drag to orbit or scroll to zoom. The slider freezes a frame. The centerline profile cuts across X at Z = 0. The displayed extrema cover the entire patch. Set **Current** above zero for a driven vortex or stream. The temperature next to each material is its reference state. Editing density, viscosity or surface tension overrides its properties.

**Liquid atlas** sweeps columns and rows and optionally unrolls a third axis into panels. One seed and one time are shared across all tiles. A swept liquid loads its reference properties first. Explicit property sweeps take precedence. The liquid selector alone preserves gravity, gas density and forcing. The world presets change the environment too.

**Save JSON** preserves the seed, time, inputs and axes. **Save array** also records all sampled rows. **Open** regenerates either from the recipe. Try [an eight-cell cube](examples/cube.json) or [a flowing melt](examples/lava.json). **Export GLB** writes the selected 256 × 256 cell surface in metres with Y up, normals, colors and a recipe in node extras. It is an open surface with 66,049 vertices. The live sky reflections, camera and animation stay in the viewer.

## Development

Run `npm ci`, then `npm test` and `npm run build`. The optional `npm start` serves a rebuilt page at [localhost port 4176](http://127.0.0.1:4176). Run `npm run bench` for a CPU field benchmark.

```js
import { preset } from './src/model.js'
import { field } from './src/field.js'
const model = field(preset('Titan lake'), 1729, 256)
const heights = model.frame(1).h.slice()
```

Samples are in metres, indexed by x + (n+1)z from the corner (−span/2, −span/2), with spacing span/n. A model reuses buffers each frame. Copy any arrays you want to keep. The procedural recipe is the source for each resolution. No Gaussian fit is baked in.

## Model and assumptions

The finite-depth [gravity–capillary dispersion relation](https://thales.mit.edu/bush/wp-content/uploads/2024/03/Lec-8-Waves.pdf#page=9) gives ω² = (gk + σk³/ρ) tanh(kh). Here k = 2π/λ, σ is in N/m, ρ is liquid density and h is upstream depth. The controls display σ in mN/m. Phase speed and period refer to the central intrinsic mode. Gravity and surface tension contribute equally at λ = 2π√(σ/(ρg)). Fr = U/√(gh) and Re = Uh/ν use current speed U and kinematic viscosity ν = μ/ρ.

Seven seeded long modes carry the underlying swell. Another 29 give short directional waves. The wind sea uses wind and gas density at both scales, while the swell permits calm local air. The spectrum is illustrative. The [weak-viscosity approximation](https://zakharov75.itp.ac.ru/static/local/zve75/zakharov/2008/2008-03-Viscousity.pdf) gives an amplitude decay rate 2νk². Driven modes are weighted by one period of damping. Extending this to highly viscous melts, shallow water or large disturbances is an artistic extrapolation.

The shelf integrates a local wave number at constant frequency over a one-dimensional depth ramp. Its shoaling gain and depth limit are heuristic. A uniform current adds a phase shift. Impact packets propagate at the numerical derivative dω/dk. The rotating depression has an idealized solid-body core and inverse-radius outer velocity. The stream uses advected folds. Both include prescribed perturbations. The single-valued height field cannot overturn, conserve displaced volume in general, form spray or solve turbulence. Foam, reflections, melt color and thermal glow are cues for reading the shape.

Methane and ethane lakes motivate the [Titan case](https://science.nasa.gov/saturn/moons/titan/facts/). The 94 K methane setting uses [17.8 mN/m](https://iopscience.iop.org/article/10.3847/PSJ/ac3d27) and rounded illustrative fluid properties. The 1,450 K melt falls within the [USGS basalt eruption temperature range](https://volcanoes.usgs.gov/volcanic_ash/glossary/basalt.html). Europa brine assumes a hypothetical cavity with a free surface. The original six surface processes keep fixed material properties. The Swell lab adds a separate thermal and phase approximation. Users can deliberately sweep physically implausible combinations.

## Performance experiments

The neighboring Beach project inspired depth-dependent travel caching and the separation of swell from wind ripples. Hydros has no runtime dependency on Beach. For a fixed patch, the spatial sine and cosine coefficients are cached. Playback combines them using one sine/cosine pair per mode per frame. The cache costs up to 36 × 2 × (n+1)² float32 values. Shorter modes than 2.4 samples per upstream wavelength are omitted at each resolution. Local shoaling can still alias. Previews use 64 cells per edge, playback 160, GLB export 256.

The benchmark measures 60 frames after 12 warm-ups, excluding setup, normal calculation, UI and rendering. In one local run at 160 cells per edge the median field time was 0.79 ms for Ocean swell and 6.15 ms for Rain on a pool. The impact model evaluates six changing radial distances per sample. These are machine-specific observations. GPU and end-to-end frame times are separate measurements.
