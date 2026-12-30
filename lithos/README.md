# Lithos

[Orbit a river deposit](https://splativerse.github.io/studies/lithos/dist/lithos.html#cobbles). Close the material viewer, adjust **Gap fill**, **Sorting** or the second material, then reopen **Ground & PBR preview**. [Try the texture viewer](https://splativerse.github.io/studies/lithos/dist/lithos.html#textures) · [Wavelet controls and PBR exports](../materials/)

[Open the self-contained rock atlas](https://splativerse.github.io/studies/lithos/dist/lithos.html) in a WebGL 2 browser. It works offline. [Research notes](STUDY.md) describe the geological references and the limits of the model.

![Sixteen environments at four degrees of exposure](examples/worlds.png)

## Three ways to explore

1. In **World survey** hover any cell for its values. Compare Titan and Pluto at the bottom left. Both start with water ice. Read down each column to see how the same seed changes as exposure increases.
2. In **Birth & erosion**, inspect a sample and select **Fresh break**. This sets exposure to zero while keeping the seed and structure. Drag the exposure slider to compare the fresh material with later surface alteration.
3. In **Sand to boulders**, switch between **Fit each** and **True scale**. Choose a grain, zoom in and inspect the scale bar. Select **Deposit** to start with 45 clasts. Gap fill places smaller stones between them.

**Local** chooses material from the world. **Typical** chooses formation from material and site. Make either explicit to run controlled comparisons. The studies deliberately permit speculative combinations.

**Inspect base sample** opens exactly the control values. Each sweep replaces the selected fields with samples from their full ranges. Switching an axis frees its old value for direct control. In surveys the first axis selects every world or every origin. Other layouts pair X and Y, then use Z panels or further pairs of axes to encode larger blocks of rows and columns. The 6D view supports 729 combinations and the 8D view supports 256.

**Save array** writes the recipe and row-major matrix as JSON. **Save JSON** in the inspector writes the displayed single sample or deposit. **Open** accepts either. **Export GLB** includes vertex colors, normals, material and recipe metadata. The camera, scale bar and preview shadows stay outside the export.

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
