# Botanist

Open a [woodland](https://splativerse.github.io/studies/botanist/dist/botanist.html#woodland), [wet meadow](https://splativerse.github.io/studies/botanist/dist/botanist.html#meadow), [shrubland](https://splativerse.github.io/studies/botanist/dist/botanist.html#shrubland) or [desert](https://splativerse.github.io/studies/botanist/dist/botanist.html#desert). Expand **Space claims** in the 3D preview and move **Stand density** from zero to 150%. Watch where neighbors establish as the original plants and rocks hold their places. The slider preserves your tile seed and material mix. Hover over a circle to identify the plant.

[Visit a black sand palm grove](https://splativerse.github.io/studies/botanist/dist/botanist.html#beach). Try changing **Geological setting** to clinker or ropy lava. **Site estimate** suggests a substrate from the climate and community. **Soil only** removes Lithos material and stones. The same controls appear beside the 3D preview. Changes regenerate the bed and survey. Export a custom material mix before switching sites.

[Inspect nunatak lichens](https://splativerse.github.io/studies/botanist/dist/botanist.html#nunatak). Slide **Rock cover** to zero to compare with continuous ice at the same temperature. The EF reference profile lists rock lichen under `conditionalForms`.

[Prairie in bloom](https://splativerse.github.io/studies/botanist/dist/botanist.html#prairie-bloom) puts four grasses and flowering herbs on the same plot. Wildflower density controls recruitment near the original plants. Grasses keep their claims as you vary the flowers. The spikes represent a generic mature grass head. [Reproduce both prairie examples with the CLI](../cli/README.md#prairie-in-bloom).

[See a shortgrass plot](https://splativerse.github.io/studies/botanist/dist/botanist.html#shortgrass). **Grass density** fills the space between sampled plants with nearby grass clumps. At zero you see only the original placements. Select a buffalograss portrait and choose **Mixed** in Plantae to inspect a stand of its own.

[Explore prairie](https://splativerse.github.io/studies/botanist/dist/botanist.html#prairie) from shortgrass through mixed-grass to tallgrass. Hold position and seed steady, then change **Plant community** to see other forms in the same climate. See the [tree scale audit](TREE_SCALE.md) for measurements.

Select **Compose PBR textures** to combine litter from the sampled community with its substrate. Saved surveys include the initial material recipes. [Try the texture viewer](https://splativerse.github.io/studies/botanist/dist/botanist.html#textures) · [Wavelet controls and PBR exports](../materials/)

[Explore the atlas](https://splativerse.github.io/studies/botanist/dist/botanist.html) · [Download the climate profiles](https://splativerse.github.io/studies/botanist/dist/climates.json) · [Model and sources](STUDY.md)

How far into the tundra would you still expect to see a conifer? Choose **Treeline**, set **Local variation** to zero and drag **Position** toward the tundra. Raise local variation to see pockets of woodland persist where the mean climate has crossed the boundary.

Choose any two Köppen–Geiger codes or select a row under **All 30 climate profiles** to start from one reference site. The bands show the fraction of 512 local climates in each class. The title describes the climate at the mean.

The 32 marks are individual draws. A portrait shows a representative of each possible growth form, its probability and its observed count in those draws. Select a mark or portrait to inspect that individual in [Plantae](https://splativerse.github.io/studies/plantae/dist/plantae.html). Each portrait fits its frame, so compare the heights in metres.

**Shuffle** changes the seed. **Save survey** records the settings, mean environment, class weights, form probabilities, individual sites and Plantae recipes. **Open** regenerates the survey from the saved settings.

## Use the data

The version 1 [reference file](https://splativerse.github.io/studies/botanist/dist/climates.json) contains a `profiles` array indexed here by climate code. All values describe hypothetical sites. See the [field definitions](STUDY.md#environmental-values) before using them in a simulation.

```js
const data = await fetch('https://splativerse.github.io/studies/botanist/dist/climates.json').then(r => r.json())
const climates = new Map(data.profiles.map(site => [site.code, site]))
const { monthlyTemperatureC, pressureKPa, soilWaterFraction, growthForms } = climates.get('Cfb')
```

For a seeded transition, run this from the repository root in an ES module after installing the dependencies.

```js
import { initial, survey } from './botanist/src/model.js'
const { environment, weights, plots } = survey({ ...initial, from: 'Dfc', to: 'ET', position: 55, spread: 70, seed: 81 })
```

Each plot has an `environment` and a `plant` with a seed and parameters. A plot on ice has a null plant. An exposed EF rock can carry a lichen mat. The `bare` probability and all form weights sum to one.

## Build

The bundled page runs offline. Keep the repository folders together to open a specimen in Plantae. WebGL 2 powers the portraits.

```sh
npm ci --prefix plantae
npm ci --prefix lithos
cd botanist
npm ci
npm test
npm run build
```

The build regenerates both the standalone HTML and the climate data in `dist/`.
