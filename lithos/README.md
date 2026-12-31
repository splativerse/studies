# Lithos

Open [sandstone ledges](https://splativerse.github.io/studies/lithos/dist/lithos.html#sandstone), [thin flakes](https://splativerse.github.io/studies/lithos/dist/lithos.html#flakes) or [broken slabs](https://splativerse.github.io/studies/lithos/dist/lithos.html#slabs). Keep the seed fixed and use **Composition** to switch between them. The [CLI](../cli/README.md) accepts the same field presets.

![A sandstone field at seed 42 with angular blocks, thin wedges and a layered floor](examples/sandstone.png)

The [first CLI example](../cli/README.md) renders this field with cleavage at 90, roundness at 8 and six octaves of material variation.

**Cleavage** controls how readily the model splits a rock into sheets. The study uses this as a general control for planar weakness. In sandstone the planes represent parting along bedding. **Roundness** adjusts edge wear. Zero favors angular joints, 50 keeps the local weathering estimate, and 100 maximizes smoothing. **Proportions** controls the overall aspect ratio. Try the **Cleavage & roundness** study to compare both axes on one specimen.

The seeded mesh varies joint faces, broken corners, taper, thickness and exposed steps. The same parent material supplies the plate pattern on the ground. Changing **Rock** in the material viewer overrides the texture alone. Editing a field parameter rebuilds the mesh and restores its ground recipe. Overlapping layers in the material use a single height per texel. The mesh generator approximates fracture surfaces and retains one connected mesh per stone.

[Open a volcanic field](https://splativerse.github.io/studies/lithos/dist/lithos.html#lava). Change **Composition** to compare [pāhoehoe](https://splativerse.github.io/studies/lithos/dist/lithos.html#pahoehoe), [ʻaʻā](https://splativerse.github.io/studies/lithos/dist/lithos.html#aa), [andesite blocks](https://splativerse.github.io/studies/lithos/dist/lithos.html#blocks), [scoria](https://splativerse.github.io/studies/lithos/dist/lithos.html#scoria) and a [basalt strand](https://splativerse.github.io/studies/lithos/dist/lithos.html#strand). Change the ground independently. **World blend** switches to a repeating grid for comparison.

For any existing sample, choose **Field** to keep the center stone and vary three populations around it. The numbers are counts and long-axis ranges. The spacing control changes the area searched for free positions. Close the material viewer to edit sorting, mix another material or save geometry. Field edits regenerate the default materials, so export any custom mix first.

[Orbit a river deposit](https://splativerse.github.io/studies/lithos/dist/lithos.html#cobbles). Close the material viewer, adjust **Gap fill**, **Sorting** or the second material, then reopen **Ground & PBR preview**. [Try the texture viewer](https://splativerse.github.io/studies/lithos/dist/lithos.html#textures) · [Wavelet controls and PBR exports](../materials/)

[Open the self-contained rock atlas](https://splativerse.github.io/studies/lithos/dist/lithos.html) in a WebGL 2 browser. It works offline. [Research notes](STUDY.md) describe the geological references and the limits of the model.

![Sixteen environments at four degrees of exposure](examples/worlds.png)

## Three ways to explore

1. In **World survey** hover any cell for its values. Compare Titan and Pluto at the bottom left. Both start with water ice. Read down each column to see how the same seed changes as exposure increases.
2. In **Birth & erosion**, inspect a sample and select **Fresh break**. This sets exposure to zero while keeping the seed and structure. Drag the exposure slider to compare the fresh material with later surface alteration.
3. In **Sand to boulders**, switch between **Fit each** and **True scale**. Choose a grain, zoom in and inspect the scale bar. Select **Deposit** to start with 45 clasts. Gap fill places smaller stones between them.

**Local** chooses material from the world. **Typical** chooses formation from material and site. Make either explicit to run controlled comparisons. The studies deliberately permit speculative combinations.

**Inspect base sample** opens exactly the control values. Each sweep replaces the selected fields with samples from their full ranges. Switching an axis frees its old value for direct control. In surveys the first axis selects every world or every origin. Other layouts pair X and Y, then use Z panels or further pairs of axes to encode larger blocks of rows and columns. The 6D view supports 729 combinations and the 8D view supports 256.

**Save array** writes the recipe and row-major matrix as JSON. **Save JSON** in the inspector writes the displayed single sample, deposit or field. **Open** accepts either. **Export GLB** includes vertex colors, normals, material and recipe metadata. The camera, scale bar and preview shadows stay outside the export.

[Example Titan deposit](examples/titan.glb) · [Matching recipe](examples/titan.json)

## Development

Use Node.js 22 or later. Running the following commands from this directory installs the pinned dependencies, checks the generator, reproduces the experiment and builds the offline page.

```sh
npm ci
npm test
npm run study
npm run build
npm start
```

The last command builds and serves the atlas at http://127.0.0.1:4174. Restart after editing. The built page is portable and includes a copy of the Three.js license.

## Generator API

```js
import { defaults } from './src/model.js'
import { specimen, deposit, measure } from './src/rock.js'

const p = { ...defaults, world: 'Titan', size: 120, exposure: 75 }
const stone = specimen(1729, p)
const { volume, area, sphericity } = measure(stone.geometry)
const patch = deposit(1729, p, 60)
```

Size is in millimetres. Output coordinates are metres, Y up, bottom at zero. The optional third argument to specimen sets detail from 1 to 6. Level 6 has 81,920 triangles. Preview levels use fewer vertices. For reproducible geometry keep the version, parameters, seed and detail level together. Each mesh owns its geometry and material. Dispose both when finished.
