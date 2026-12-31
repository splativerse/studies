# Cosmos

[Open the structure atlas](https://splativerse.github.io/studies/cosmos/dist/cosmos.html). Compare an open star cluster with a galaxy cluster. The scale bar changes from parsecs to megaparsecs.

Open a [galaxy group](https://splativerse.github.io/studies/cosmos/dist/cosmos.html#group) or [galaxy cluster](https://splativerse.github.io/studies/cosmos/dist/cosmos.html#cluster). Zoom in on the central galaxy, then change the detail budget. The same members stay in place. [Local Vulkan comparison](../vulkan/README.md)

Try [curved filaments](https://splativerse.github.io/studies/cosmos/dist/cosmos.html#web) and [void walls](https://splativerse.github.io/studies/cosmos/dist/cosmos.html#walls). Select **Trace**, then vary **Curve share** and compare the couplings. [Bézier Gaussian renderer notes](BEZIER.md) · [300–2,500 nm spectra](../atlas/README.md#wavelength-experiments)

Open the [cosmic web](https://splativerse.github.io/studies/cosmos/dist/cosmos.html#web). Reduce slice thickness and drag to rotate the cut through the distribution. Switch to **Void walls** with the same seed and void count. Compare where the thin sheets meet with the brighter strands in the full network.

**Save study** preserves settings. **Relightable field** exports intrinsic properties. **3DGS PLY** writes a static Gaussian cloud. [Field format and rendering](../atlas/) · [Field notes](STUDY.md)

Open `dist/cosmos.html` offline, or run `npm ci`, `npm test` and `npm run build` here.

## Inside a galaxy

[Open a spiral](https://splativerse.github.io/studies/cosmos/dist/cosmos.html#spiral) and turn it **Edge-on**. Move **Dust extinction** to zero. Compare the thin and thick disks in **Isolate**, then inspect the young stars and H II regions face-on. Try the same experiment with [broken arms](https://splativerse.github.io/studies/cosmos/dist/cosmos.html#flocculent), a [ring galaxy](https://splativerse.github.io/studies/cosmos/dist/cosmos.html#ringGalaxy) or an [interacting pair](https://splativerse.github.io/studies/cosmos/dist/cosmos.html#pair).

Expand **Resolve individual stars**. Pick a stellar population, a parent and up to three successive branches. Select a point to inspect it. **Export sample** saves the 3D positions in parsecs, stellar properties and path from the original Gaussian. Changing the display budget keeps those stellar samples in place.

## Gravitational encounters

[Open the interacting pair](https://splativerse.github.io/studies/cosmos/dist/cosmos.html#pair). Move the time slider to −144 Myr and press **Play encounter**. Choose **Grazing**, then **Counter-rotating**. Watch the companion’s tidal tail as the tilt changes. Set **Mutual gravity** to zero for a control run at the same closest approach and speed.

Save the recipe to reproduce the selected time. **Relightable field** includes the two centers, the fraction of each outer disk beyond 1.25 nominal radii and a cubic Bézier motion segment per Gaussian. **3DGS PLY** captures only the selected instant. Older interacting-pair recipes now open with the default orbit.

## Paired fields

From the repository root, use Node.js to generate a single matched example for a multiscale reconstruction experiment.

```sh
node cosmos/pairs.mjs spiral 1729 24000 > spiral-1729.json
```

The arguments select morphology, seed and fine sample budget. See the [generator](src/galaxy.js) for accepted galaxy names. Budgets are 2000, 8000, 24000 and 64000. The [research notes](STUDY.md#paired-fields-and-learning) explain the hierarchy and its limits.
