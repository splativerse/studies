# Splativerse planetary and cosmic studies

**[Open the interactive studies](https://splativerse.github.io/studies/)** · **[CLI guide](cli/README.md)** · **[Compare JavaScript and Vulkan locally](vulkan/README.md)** · **[Use the shaders in Splativerse](vulkan/ENGINE.md)**

Explore scales and processes, from the growth of a leaf to the filaments between galaxies. Each study lets you change one condition at a time. Keep the seed fixed to compare how the same starting point responds.

| Run in your browser | Try this | Documentation |
| --- | --- | --- |
| [Plantae](https://splativerse.github.io/studies/plantae/dist/plantae.html) | Follow a tree [from sprout to windfall](https://splativerse.github.io/studies/plantae/dist/plantae.html#lifecycle). | [Guide](plantae/) · [Field notes](plantae/STUDY.md) |
| [Botanist](https://splativerse.github.io/studies/botanist/dist/botanist.html) | Try [palms on black sand](https://splativerse.github.io/studies/botanist/dist/botanist.html#beach) or download [30 climate profiles](https://splativerse.github.io/studies/botanist/dist/climates.json). | [Guide](botanist/) · [Field notes](botanist/STUDY.md) |
| [Lithos](https://splativerse.github.io/studies/lithos/dist/lithos.html) | Mix [volcanic rocks and tephra](https://splativerse.github.io/studies/lithos/dist/lithos.html#lava) or compare weathering across worlds. | [Guide](lithos/) · [Field notes](lithos/STUDY.md) |
| [Atmos](https://splativerse.github.io/studies/atmos/dist/atmos.html) | Build a cloud system or compare [water rain](https://splativerse.github.io/studies/atmos/dist/atmos.html#rain) with [methane rain](https://splativerse.github.io/studies/atmos/dist/atmos.html#methaneRain). | [Guide](atmos/) · [Field notes](atmos/STUDY.md) |
| [Planet Lab](https://splativerse.github.io/studies/planet/dist/planet.html#lab) | Assemble a planet. Track currents, fronts and clouds over two different surfaces in the same wind. | [Guide](planet/) · [Field notes](planet/STUDY.md) |
| [Geologist](https://splativerse.github.io/studies/planet/dist/planet.html#geologist) | Zoom from a globe into a volcanic field, trace a fracture or compare parent and child tiles. | [Tile guide](planet/TILES.md) · [90 m coast](https://splativerse.github.io/studies/planet/dist/planet.html#diffusion) |
| [Hydros](https://splativerse.github.io/studies/hydros/dist/hydros.html) | Watch a wave cross a shelf or freeze the surface of a [methane lake](https://splativerse.github.io/studies/hydros/dist/hydros.html#ice). | [Guide](hydros/) · [Field notes](hydros/TRANSFER.md) |
| [Sonus](https://splativerse.github.io/studies/sonus/dist/sonus.html) | Follow a crest along the shore or change a canyon slope and listen for the echo. | [Guide](sonus/) · [Field notes](sonus/STUDY.md) |
| [Animalia](https://splativerse.github.io/studies/animalia/dist/animalia.html) | Compare a gull, a cricket chorus and a whale call at different ranges. | [Guide](animalia/) · [Field notes](animalia/STUDY.md) |
| [Small Bodies](https://splativerse.github.io/studies/small/dist/small.html) | Compare ring profiles and Gaussian splats, inspect a [loose aggregate](https://splativerse.github.io/studies/small/dist/small.html#rubble) or follow a comet toward the Sun. | [Guide](small/) · [Field notes](small/STUDY.md) |
| [Orbis](https://splativerse.github.io/studies/orbis/dist/orbis.html) | Explore [planet classes](https://splativerse.github.io/studies/orbis/dist/orbis.html#classes), compare [planetary interiors](https://splativerse.github.io/studies/orbis/dist/orbis.html#cutaway) or follow [impact remnants](https://splativerse.github.io/studies/orbis/dist/orbis.html#impact) and debris rings. | [Guide](orbis/) · [Field notes](orbis/STUDY.md) |
| [Astra](https://splativerse.github.io/studies/astra/dist/astra.html) | Compare stellar cores and winds, then follow [a red supergiant through a dust event](https://splativerse.github.io/studies/astra/dist/astra.html#variable). | [Guide](astra/) · [Field notes](astra/STUDY.md) |
| [Nebulae](https://splativerse.github.io/studies/nebulae/dist/nebulae.html) | Isolate one star inside a dusty nursery and vary the obscuration. | [Guide](nebulae/) · [Field notes](nebulae/STUDY.md) |
| [Cosmos](https://splativerse.github.io/studies/cosmos/dist/cosmos.html) | Resolve stars in a galaxy or slice through the [cosmic web](https://splativerse.github.io/studies/cosmos/dist/cosmos.html#web). | [Guide](cosmos/) · [Field notes](cosmos/STUDY.md) |

The studies run locally in your browser. Plantae, Botanist, Lithos and Hydros use WebGL 2. The field notes explain the models, assumptions and limits of each experiment.

Plantae, Lithos and Botanist share a [seamless material generator](materials/). Try [deforming leaf veins](https://splativerse.github.io/studies/plantae/dist/plantae.html#textures), [weathering rock](https://splativerse.github.io/studies/lithos/dist/lithos.html#textures) or [mixing forest litter](https://splativerse.github.io/studies/botanist/dist/botanist.html#textures). Each tile exports five PBR maps and a replayable recipe.

All four space atlases share a [Gaussian renderer](atlas/). Compare orbital arcs and compact knots in the [protoplanetary disk](https://splativerse.github.io/studies/nebulae/dist/nebulae.html#disk), [planetary rings](https://splativerse.github.io/studies/orbis/dist/orbis.html#splats) and [stellar winds](https://splativerse.github.io/studies/astra/dist/astra.html#splats). Export the curves and ordinary Gaussians together as JSON or expand them into a static 3DGS PLY. Cosmos also generates [matched fields at three scales](cosmos/README.md#paired-fields).

Orbis and Astra include a [VPLanet reference run](https://splativerse.github.io/studies/orbis/dist/orbis.html#vplanet). Follow a young star’s XUV flux and the loss of a mini-Neptune’s hydrogen envelope over ten million years.

The two audio studies share a [propagation model](acoustics/) and use measurements from [Nature sounds](https://github.com/hummat/nature-sounds) by Matthias Humt. Press **Play** to hear a signal.

## Appearance

Use the top row to switch studies or select **Studies** to return to the launcher. The monitor button follows your system theme. Choose the sun for light mode or the moon for dark mode. The website remembers the setting across all studies when browser storage is available.

## Command line

The [CLI guide](cli/README.md) covers twelve direct commands and Geologist through Planet Lab, [editable JSON](cli/README.md#json-round-trips) and [inline Kitty previews](cli/README.md#kitty-images). Try [Prairie in bloom](cli/README.md#prairie-in-bloom) for a mixed stand with flowers and seed heads. The Bash launcher uses Node.js 22+ and offers to install missing npm packages and Chromium. Plantae, Botanist and Lithos can also bake a five-map PBR material.

```sh
./study --help
./study botanist --config cli/prairie.json --preview prairie.png
./study atmos --config cli/cloud.json --preview cloud.png
./study lithos --preset "Sandstone ledges" --seed 42 --preview ledges.png --pbr ledges.zip
```

## Run offline

[Download the repository](https://github.com/splativerse/studies/archive/refs/heads/main.zip), extract it and open the top-level `index.html`. Each study also works on its own as a single HTML file in its `dist/` directory. No server or installation is needed.

## Develop a study

Each folder has its own source, dependencies, examples and tests. Keep the repository layout intact when building. Each build embeds the shared theme and navigation in its standalone HTML. With Node.js and npm installed (tested with Node.js 26), run these commands inside the study you want to change.

```sh
cd hydros
npm ci
npm test
npm run build
```

Open `dist/hydros.html` to check the result. Substitute the corresponding folder and filename for another study. GitHub Pages serves the root of `main`, so commit the rebuilt HTML alongside source changes.

Botanist uses Plantae to generate its specimens. Install dependencies in both directories and rebuild Botanist when changing the plant generator.

## Develop shaders for Splativerse

Studies owns the JavaScript models, the Vulkan shader sources and the checks that compare them. The goal is for a Splativerse developer to reproduce a known result from each study and use the relevant shader stage in the engine.

Start with [Why Studies uses splats](SPLATS.md) for the shapes, the lighting data they carry and illustrated examples of what gets lost when detail is reduced.

1. **Explore in JavaScript.** Pick a feature to preserve, such as the gaps between seed heads or the dust lanes in a galaxy. Save the seed and controls once the result looks right.
2. **Match the reference in Vulkan.** [Freeze a local target](vulkan/README.md#first-comparison), adjust the shader and compare both outputs at the same settings. Check another seed and scale before handing it over.
3. **Share a reproducible case.** [Verify the native output](vulkan/ENGINE.md#build-and-run) and give the engine team the Studies revision, replay command, expected result and known differences. Identify which inputs still come from JavaScript.

The Splativerse provider owns stable identities and placement decisions. The worker and Ray handle world transforms, materials and [transitions from nearby geometry to distant splats](vulkan/README.md#rays-level-of-detail-hierarchy). Check those transitions in Ray. The local comparisons cover individual shader stages.

## Add a study

Add one entry to [studies.js](studies.js) and a matching `previews/<id>.png`. The launcher and navigation use the same list. Follow an existing study’s layout, set `data-current` on the navigation to its ID, and build `<id>/dist/<id>.html` with [embedShell](embed.mjs). Rebuild every study after changing the shared files so the offline pages include the new links.
