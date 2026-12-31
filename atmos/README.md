# Atmos

An independent, offline cloud study for procedural worlds. Open [Atmos](https://splativerse.github.io/studies/atmos/dist/atmos.html) directly in a browser. The page includes the renderer and generator, with no server, model weights, texture assets or GPU requirements.

## Planetary flow

[Compare analytic winds and a forced fluid](https://splativerse.github.io/studies/atmos/dist/flow.html) on the same seeded planet. Pick a cloudy site and open its saved recipe here. [CLI, visual results, timing and Modules handoff](FLOW.md)

## Deep atmospheres

Explore [Jupiter](https://splativerse.github.io/studies/atmos/dist/atmos.html#jupiter), [Saturn](https://splativerse.github.io/studies/atmos/dist/atmos.html#saturn), [Uranus](https://splativerse.github.io/studies/atmos/dist/atmos.html#uranus), [Neptune](https://splativerse.github.io/studies/atmos/dist/atmos.html#neptune) or a [hypothetical super-Earth](https://splativerse.github.io/studies/atmos/dist/atmos.html#superearth). Choose a preset from the gas menu in either view. **Vertical window** covers 16 to 256 km above the launch pressure. Compare the shaded pressure boundaries with the actual cloud in the vertical section.

Each experiment follows one condensate layer. **Condensate retained** controls the fraction of diagnosed condensate that remains in the cloud. [Model limits, pressure ranges and sources](SYSTEMS.md#deep-atmospheres)

## Cloud variation and growth

[Play a cold front](https://splativerse.github.io/studies/atmos/dist/atmos.html#coldfront). Move **Evolution** to zero and press **Play**. Watch the band form, then try **Cold air contrast** at 0 K. Click a site to compare its lift, growth stage and time of first cloud. **Limit growth by ascent time** also works in the other systems.

In the [Cloud atlas](https://splativerse.github.io/studies/atmos/dist/atmos.html), click **Shuffle tiles** for a new main seed and one reproducible seed per sample. Toggle **Vary by tile** to switch between independent and shared seeds with the same main seed. Hover to see a tile’s seed or select the tile to inspect and export it.

Open **Shape & size seeds** to shuffle the cloud outline or width independently. A blank field follows the main seed. **Save group** or **Save array** keeps those choices. [Reproduce the experiment](SYSTEMS.md#cold-front-passage)

Compare [ground shadows](https://splativerse.github.io/studies/atmos/dist/atmos.html#isolated) with the [lower cloud deck](https://splativerse.github.io/studies/atmos/dist/atmos.html#jupiter). Adjust **Sun elevation** to change shadow length. The lower layer is for viewing only.

Open the [anvil experiment](https://splativerse.github.io/studies/atmos/dist/atmos.html#anvil). Switch between the density field, Gaussian bodies and **Gaussian + Bézier**. [Model and comparison](BODIES.md#energetic-anvils)

Compare the [surface-fed tower](https://splativerse.github.io/studies/atmos/dist/atmos.html#isolated) with the [deep hydrogen deck](https://splativerse.github.io/studies/atmos/dist/atmos.html#jupiter). The **Pressure layer** option also works with air, methane and custom blends. [Launch conditions and cloud bases](SYSTEMS.md#where-the-updraft-begins)

## Compare the latest experiments

- [Water rain](https://splativerse.github.io/studies/atmos/dist/atmos.html#rain) and [methane rain](https://splativerse.github.io/studies/atmos/dist/atmos.html#methaneRain) open the precipitation study. Change drop size and collection threshold, then **Save precipitation** to export a surface event. [Fallout model and scope](FALLOUT.md)

- [Cloud atlas at 35% humidity and 4 km of lift](https://splativerse.github.io/studies/atmos/dist/atmos.html#lift35) opens the striping case. Compare **Adaptive blocks** with **Free · matched count**, then **Free centers**. Toggle **Internal light preview**. [Image comparison](examples/humidity-35.jpg) · [Study packet](examples/lift-35.zip)
- [Isolated cell](https://splativerse.github.io/studies/atmos/dist/atmos.html#isolated) opens the uncompressed 160³ extinction field. Switch to **Metaballs** to adjust hardness and residual detail, or **Gaussian bodies** to compare falloff.
- [Frontal cyclone](https://splativerse.github.io/studies/atmos/dist/atmos.html#front) opens the revised wind-up and frontal bands. **Cell volume** regenerates a local site. **Full system** returns to the regional overview.
- [Edit atmosphere](https://splativerse.github.io/studies/atmos/dist/atmos.html#atmosphere) mixes gases by mole or mass before cloud generation. [Methane example](examples/isolated-methane.json)

[Methods, results and limitations](BODIES.md) cover both fits, diagnostic lighting, gas mixtures and physical units. Run `npm run lift` and `npm run profiles` to repeat the experiments.

## From cells to weather systems

Open [Systems](https://splativerse.github.io/studies/atmos/dist/atmos.html#systems) or choose **Systems** alongside **Cloud atlas**. The same base conditions and seed drive the group. Select one of seven organizations from a single tower in a 24 km window to a frontal system in a 3,200 km window.

- Click the map to move the vertical section. Scroll to zoom or use **Cell volume**. Tilt the projection to see the depth of the system. Set tilt to zero for pressure contours. The view uses a flat local coordinate frame.
- Set **Altitude slice** and move the height slider. The pressure readout follows the cursor. Cell statistics come from the closest potential site. The site overlay distinguishes cloudy and clear locations.
- Compare 0, 30 and 60 minutes. Toggle **Exchange between cells** while holding time and seed fixed. These snapshots recompute a simplified heat and moisture budget at fixed sites.
- Open [eastward wind](examples/ridge-0.json) and [westward wind](examples/ridge-180.json) in turn. Both use the same 26 sites and terrain. Alternatively change **Wind toward** by 180° in the sidebar. The atlas also lets you sweep signed vertical wind and wind direction.
- **Save group** writes a JSON recipe. **Export group** adds a selected density volume or regional Gaussian data, membership, energy and moisture diagnostics, and the local background profile. [Sample group ZIP](examples/convective-complex.zip)

[System model and experiment notes](SYSTEMS.md) cover the atmospheric layers, radiation, carrier gases, cloud interactions, precipitation limits and compression results.

## First experiments

1. Start with **Cloud onset**. Move across the grid to add humidity. Move down to steepen the temperature lapse rate. Compare the panels to see how high an external force lifts the parcel. Clear cells are valid samples.
2. **Inspect base sample** opens the exact slider values. Select a cell to inspect the swept values instead. Drag to orbit, scroll to zoom and move the divider to compare the extinction volume against an analytic Gaussian approximation. Arrow keys and plus/minus also work in the focused view.
3. Try **Marine layer**. Select **Inside** and sweep the section through the cloud. Change block width and sun angle. Compare the errors in opacity and solar transmission. Choose **Adaptive blocks** to fit a smaller variable-size partition. The inspector also compares the original and reconstructed warm rain conversion estimates. The translucent gold section is a diagnostic false color display.
4. Try **Surface convection** with forced lift set to zero. Step through the heat sweep and watch the warmest parcels rise. In **Methane over Titan**, the fluid, units, dry carrier, pressure, gravity and default exposure change together. Both cold studies are exploratory.
5. Choose 2, 3, 6 or 8 axes. X and Y vary within a panel. Subsequent pairs advance across and down groups of panels. Cubes use one panel per Z. Each axis replaces the corresponding base value. Wind direction sweeps from east (0°) clockwise through north (270°), avoiding duplicate orientations. Forced lift sweeps from 0.75 to 4 km and can be set to zero on the base. By default the same integer seed drives every cell for controlled comparisons.

New browser studies assign 30% of absorbed direct light to sensible heating, except the deep atmosphere and cold front examples. The original example recipes and CLI baselines keep solar heating off to reproduce the first study. The atlas uses lower resolution previews. The inspector regenerates the selected case at 96³ and uses a common camera for both fields. True scale in the array sets a common camera distance, centered on each sample. **Save array** writes the two-dimensional parameter array and sweep description. **Save JSON** in the inspector saves a single recipe. **Open** accepts either JSON format. The recipe controls shape, light and Gaussian fitting method. It omits temporary orbit, zoom and divider settings.

## Research outputs

**Export study** writes a ZIP with a replay recipe, column profile, raw extinction, Gaussian parameters, block offsets for partitioned fits, 12 matched pairs of transparent PNGs and calibrated camera poses. The rig is fixed for reproducibility. [An example packet](examples/cloud-onset.zip) and [budget results](examples/budget.json) are included. [STUDY.md](STUDY.md) documents units, numerical tests, assumptions, data formats and sources.

The Gaussian mixture is resampled onto the same lattice as the original for a controlled comparison. This measures representation loss. It cannot establish a speedup in a production renderer. No neural network is trained here.

## Development

Use a recent Node.js with the built-in test runner, such as Node 26. Run from this folder.

```sh
npm ci
npm test
npm run build
npm start
```

The optional server builds once and serves the standalone page on [localhost port 4175](http://127.0.0.1:4175). The source page uses an import map for Three.js simplex noise and fflate. All volume generation, rendering, Gaussian fitting and study scripts live here.

```sh
npm run study
npm run study -- --examples
npm run corpus -- /tmp/atmos-research
```

The second command refreshes the checked-in examples. The last creates a **new** directory containing seven seeds × twelve base studies. It refuses to overwrite an existing directory. See the seed partitions in [src/packet.js](src/packet.js). For custom research use [src/model.js](src/model.js) and the same small generator API as the CLI.

```js
import { defaults, check } from './src/model.js'
import { cloud } from './src/volume.js'
import { freeFit, reconstruct } from './src/gaussian.js'
import { light, camera, render } from './src/render.js'

const parameters = { ...defaults, rh: 88, lift: 1.2 }
check(31, parameters)
const v = cloud(31, parameters, 96)
const g = freeFit(v)
const approximation = reconstruct(v, g)
const rgba = render(approximation, light(approximation), camera(v), 256)
```
