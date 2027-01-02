# Plantae

[Compare a plant with its Vulkan shaders](vulkan/README.md) · [Development workflow](../vulkan/README.md)

Choose **Prairie grass**, set **Reproduction** to **Seed heads**, then inspect a mature **Stand**. The terminal spikes share the age and survival of the shoots carrying them. [Render the stand or compare a mixed prairie](../cli/README.md#prairie-in-bloom).

Open **Ground & PBR preview** in a specimen or mixed stand. Drag to orbit, then select a map to inspect the tile.

Try [Open pine](https://splativerse.github.io/studies/plantae/dist/plantae.html#pine) with **Lock view** enabled. Raise gravity to 2 g and compare [height across all presets](height.csv). See the [model assumptions](STUDY.md#how-tall-is-a-mature-plant).

Try [lichen on rock or bark](https://splativerse.github.io/studies/plantae/dist/plantae.html#lichen) or see the [tree scale audit](../botanist/TREE_SCALE.md). [Try the texture viewer](https://splativerse.github.io/studies/plantae/dist/plantae.html#textures) · [Wavelet controls and PBR exports](../materials/)

[Open the Three.js atlas](https://splativerse.github.io/studies/plantae/dist/plantae.html) in a WebGL 2 browser. The single file includes the engine and needs no server. [Study notes and sources](STUDY.md) describe the experiment, assumptions and results.

![An 8 by 8 array sweeping dominance across columns and branching down rows](examples/plane.png)

Start with a climate in [Botanist](https://splativerse.github.io/studies/botanist/dist/botanist.html) and select a plant to open its exact recipe here.

## Explore the life of a crown

[Open a tree in decline](https://splativerse.github.io/studies/plantae/dist/plantae.html#lifecycle). Jump to **Mature** and select **Lock view**, then compare **Sprout**, **Young** and **End**. **Plant lifecycles** sweeps generative age across the atlas. **Snags & windfalls** compares standing, stripped and branched trees at the end of life.

Set `age` directly from 0 to 100. A value of 50 preserves the mature form in earlier recipes. With `lifecycle: 'Continued growth'` older plants keep growing. With `lifecycle: 'Lifespan'`, select a `fate` of `Natural`, `Standing snag`, `Seeded windfall`, `Fallen trunk` or `Fallen crown`. See [growth and shedding](STUDY.md#generative-age-and-windfall).

- **Seasons & tilt** compares deciduous and evergreen responses. Open **Inspect base specimen** and drag **Orbit position** through 0°, 90°, 180° and 270°. Change latitude in the sidebar to reverse hemispheres. [Seasonal grid](examples/seasons.png)
- [Spring renewal](dist/plantae.html#renewal) keeps the same mature branches. Set **Leaf regrowth** to 0% and **Flower opening** to 100% to see blossoms on bare wood. Raise regrowth to watch leaves unfold. Set both to 100% to let the orbit control their return. [Repeat this comparison from the CLI](vulkan/README.md#spring-renewal-from-the-cli).
- **Dieback & retention** compares the same tree from healthy to standing dead. Move down a column to keep more dead branches attached. [Dieback grid](examples/dieback.png) · [Standing dead tree GLB](examples/snag.glb) · [Recipe](examples/snag.json)
- **Dormant or dead** shows why a winter silhouette can be misleading. Try 90° and 270° with the same seed. The living crown can leaf out again.

## Try three more experiments

1. Choose **Dominance × branching**. Move right to consolidate a spreading plant into a leader. Move down to add successive orders of branches. Set the seed to 1729 to match the image. Select a cell and drag to rotate it.
2. Choose **Alien suns** and **True scale**. Each panel fixes the pigment. Within one row, each column receives the same total flux with different photon fractions. Open a specimen and expand **Light match** for the numbers.
3. Choose **Desert rosette**, then **Inspect base specimen** and **Stand**. Toggle **Canopy slows drying**. Repeat with **Prairie grass**. Open **Detritus**, advance the time and set wood decay capacity to zero to let woody material persist while blades decay.

**Inspect base specimen** shows the preset or edited values exactly. The atlas always replaces the swept values with samples over their entire ranges. Change an axis to return its previous parameter to the base value. **Use as base specimen** copies a cell's values into the controls. **Fit each** emphasizes form. **True scale** uses one camera scale across the entire array.

**Save array** exports a row-major JSON matrix of inputs, base specimen, axes, resolution and seed. **Save JSON** inside the inspector saves the selected individual and stand settings. **Open** accepts either file. **Export GLB** exports the complete selected geometry, including any neighbors and surface debris. Hiding blades changes only the preview. The GLB includes seed and settings in the root node's extras. The [example GLB](examples/stand.glb) and [matching recipe](examples/stand.json) show seed 1729 with eight neighbors and 100 model years of litter.

## Develop

With a current Node.js installation run the following commands from this directory.

```sh
npm ci
npm test
npm run study
npm run build
npm start
```

The last command builds and serves the offline file at http://127.0.0.1:4173. Restart after editing. Alternatively, serve the project directory over HTTP after installing dependencies to load the unbundled index.html. The build outputs dist/plantae.html. Tests and the comparative experiment run without a browser.

## Integrate

```js
import { defaults, studies } from './src/model.js'
import { grow } from './src/grow.js'
import { meshPlant, meshDrops, dispose } from './src/mesh.js'

const params = { ...defaults, ...studies['Meadow blooms'][0], reproduction: 'Berries', age: 70 }
const plant = grow(1729, params)
const group = meshPlant(plant)
const drops = meshDrops(plant)
scene.add(group, drops)
// After use
scene.remove(group, drops)
dispose(group)
dispose(drops)
```

- **grow** returns the expressed traits, a parent-indexed array of shoots with points and radii, blades and reproductive attachment sites. Coordinates are in metres, Y up. An organ or shoot with a parent attaches to axes[parent].pts[node]. Primary axes have parent −1. Origin is the center of a clonal patch or base of a solitary plant. A rhizome has negative Y and is visible in the soil-free view.
- **meshPlant** turns these records into indexed Three.js geometry with normals and vertex colors. Pass true as its second argument for reduced detail. Blade sheets are double-sided. Stem intersections are deliberate and the mesh is intended for rendering. It is unsuitable for solid-volume calculations or direct fabrication.
- **layout** in src/array.js maps atlas settings to individual input records. **stand** in src/stand.js returns neighbors, positions and local resource adjustments. Pass each member's seed, params and site to grow. **litter** in src/litter.js produces the detritus ledger and a bounded sample of fallen geometry.
- Version 1 recipes contain the seed plus explicit inputs. Retain this generator version for long-term replay. Three.js UUIDs, pixel output and GLB serialization can differ between runs or platforms. Geometry generation uses seeded random streams, with a separate stream for reproductive sites.
