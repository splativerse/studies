# Planet Lab

[Open the standalone study](https://splativerse.github.io/studies/planet/dist/planet.html) · [Field notes and handoff](STUDY.md) · [Delivery goals](GOALS.md) · [Measurements](examples/measure.json)

[Build a planet](https://splativerse.github.io/studies/planet/dist/planet.html#lab) · [Inspect a volcanic field](https://splativerse.github.io/studies/planet/dist/planet.html#geologist) · [Try the 90 m coast](https://splativerse.github.io/studies/planet/dist/planet.html#diffusion)

## From orbit to a tile

Start with **Active crust**. Keep the terrain seed fixed and change one slider in **Geologic processes**. Select a layer to see where uplift, erosion, lava or impacts altered the surface. The 26 geological layers use the same scales on the globes and in **Geologist**.

Scroll over a globe to zoom up to 64×. Select a point and choose **Zoom to selection** to inspect surface B. In **Geologist**, click to centre a closer set of tiles or scroll to change scale. Compare **Parents**, **Children** and **Difference**. The cross-section and edge checks show which heights survive subdivision. Use **Centre globes here** to return to orbit. **Save planet** in Geologist also records the site, zoom, layer and local relief settings for **Open**.

![Geologist showing the Snow line coast, tile cross-section and shelf control](examples/lab.jpg)

The [coast example](https://splativerse.github.io/studies/planet/dist/planet.html#diffusion) opens at 20% shelf influence. Switch **Local relief** to compare the procedural surface, raw prediction, preserved coastline and drainage blend. One [cached Terrain Diffusion prediction](scripts/diffusion/README.md#offline-browser-preview) supplies local heights. Changing the terrain invalidates the patch. **Explore Snow line · 90 m coast** restores the example.

To predict fresh terrain, [run Terrain Diffusion locally](scripts/diffusion/README.md#run-locally) with a saved planet, terrain seed or Geologist location. [Model notes](scripts/diffusion/MODELS.md) cover the Splativerse fork, GGUF formats, precision comparisons and training data.

The [terrain detail fixture](TERRAIN-DETAIL.md) checks regional folds before drainage and protected local relief after drainage across overlapping tiles and a rotated cube edge.

## Detail across the catalogue

[Compare windward clouds](https://splativerse.github.io/studies/planet/dist/planet.html#uplift) · [Inspect a mountain coast](https://splativerse.github.io/studies/planet/dist/planet.html#inlets)

At tick 71 in **Rain shadow**, watch the parcel inspector at site 163 on B. Set **Super uplift** to 0% and the parcel has 0.92 km of lift and clear air. Return it to 94% for 1.03 km of lift and a shallow layer. The wind and humidity stay fixed. Changing **Diffusion detail** alone leaves the regional weather unchanged.

![Six Geologist windows from the same offline lab](examples/terrain-styles.jpg)

All 14 ground presets use plates. Geologist looks for an actual shore, upland, vent, impact or fracture on the selected planet. On a completely submerged world it visits a seafloor high. The search samples a bounded set of locations and can miss small islands. Click the globe and use **Zoom to selection** for an exact destination.

**Diffusion detail** starts at 80%. Select the layer of the same name to see its signed contribution in metres. At 0% the original procedural terrain returns. The lab remixes three inland samples from the [cached coast](scripts/diffusion/README.md#offline-browser-preview) at four scales. It removes the broad elevations and blends projections in body coordinates. This adds local relief including coves and islets while preserving the plate survey used by Atmos. Fine detail weakens over ice, crater floors, basin fill and lava sheets. Only the original coast has a location-specific model prediction. Finer scales are synthesized.

The four gas giants retain their pressure decks. Zoom to 16× to see smaller filaments follow the moving belts. The preview uses **Band mixing** and **Band contrast**. These optical details stay out of the cloud records.

The browser and CLI use [labPreset](src/catalogue.js). Direct callers of `preset()` retain the earlier solver fixtures, and saved planets without `detailPct` keep the procedural detail. New tile identities include the relief revision and strength. This experiment runs in JavaScript.

## Polar weather

[Open the north pole at 2×](https://splativerse.github.io/studies/planet/dist/planet.html#pole) · [Compare the solvers](scripts/spectral/README.md) · [Circulation settings](STUDY.md#ventus-circulation)

![Analytic and forced winds above the north pole of Narrow jets](examples/polar-flow.jpg)

In **Ventus · circulation**, lower **Fine eddies** to zero to see how the jet bands hide the eight polar systems. Restore it to 94% and move **Wind projection** from 0% to 100%. Only B uses the pressure step on giant worlds. On a solid world both sides use the same wind, so you can still isolate the surface response. Use **Next seeded circulation** for a new repeatable arrangement.

```sh
./study planet --preset "Narrow jets" --seed 1729 --set latitude=90 --set projectionPct=15 --set eddyPct=90 --json out/pole.json --preview out/pole.png --export field=out/pole.zip
```

## Weather and oceans

Keep the wind fixed and change what lies beneath it. In **Mixed coast**, press **Play** and follow a front inland. Click either globe to inspect the same parcel on both. The white profiles show integrated extinction viewed from the south at a common scale. Open a cloudy site's **Atmos JSON** in [Atmos](https://splativerse.github.io/studies/atmos/dist/atmos.html) for the full 96³ volume.

Drag either globe to rotate both. Uncheck **Link views** to turn just one globe over a pole, or use the tilt and longitude sliders for precise angles. Both views share the tick and selected parcel. Recheck **Link views** to align B with A, or use **Reset views** to return both to the equator at 0° longitude. **Save planet** remembers the views.

![Dry land and a mixed coast under the same wind](examples/coast.jpg)

- **Rain shadow** isolates relief. In **Surface response**, green shows ascent, red descent and blue incoming moisture.
- **Open ocean**, **Pack ice** and **Methane lakes** change the reservoir under the same circulation. Compare **Liquid currents** at 2% and 0% wind transfer.
- **Wide belts** and **Narrow jets** compare analytic forcing with a forced fluid on giant planets. Select **Wind trails**, expand **Poles and equator** and switch to the north pole. Try six jet lobes or a ring of eight storms. **Retrograde** has one reversed band.
- **Next seeded circulation** changes weather while retaining the terrain seed. **Save planet** stores the resulting controls. Each tick advances three hours. Playback interpolates the fields at thirds of a tick. Pausing or downloading returns to the displayed integer tick.

## Plates and erosion

[Turn the globe](https://splativerse.github.io/studies/planet/dist/planet.html#plates) · [Inspect the tiles](https://splativerse.github.io/studies/planet/dist/tiles.html#plates) · [Saved planet](examples/plates.json) · [Orbital and 90 m comparisons](scripts/diffusion/README.md#plates-and-drainage)

Choose **Geology → Plates and erosion** on a solid world. Change **Terrain seed** to rearrange continental blocks and plate motions, **Liquid coverage** to move sea level, and **Peak relief** to scale uplands. The same geography drives atmospheric lift, liquid availability, snow and ground tiles. Existing saves default to Orbis.

![Snow line at the same seed and target water area with Orbis on the left and plates on the right](examples/plates.png)

The optional offline comparison also covers the coarse six-face prediction. See [how the layers fit together](TILES.md#plates-and-erosion).

```sh
./study planet --preset "Snow line" --set geology=plates --set layer=surface --set longitude=18 --set latitude=0 --preview out/plates.png --json out/plates.json
```

## Surface families

[Dense impacts](https://splativerse.github.io/studies/planet/dist/planet.html#bombardment) · [Dust plains](https://splativerse.github.io/studies/planet/dist/planet.html#dust) · [Volcanic plains](https://splativerse.github.io/studies/planet/dist/planet.html#lava) · [Fractured ice](https://splativerse.github.io/studies/planet/dist/planet.html#shell)

![Four dry worlds with terrain seed 27, from dense impacts to dust, volcanic plains and a fractured ice crust](examples/surface-families.jpg)

Choose a **Surface family** on a solid world, then **Reroll surface · keep plates**. This draws a new set of strengths from the family and increments the feature seed. It keeps terrain seed, liquid budget, rock scale, weather settings, time and view. Adjust any of the controls afterward. **Next seeded planet** also changes the underlying planet. A family sets starting conditions only. Saves contain all the resolved values.

Open **Geologist** to inspect surface B. Select [a single crater](https://splativerse.github.io/studies/planet/dist/tiles.html#single), [an oblique strike](https://splativerse.github.io/studies/planet/dist/tiles.html#oblique), [a pair](https://splativerse.github.io/studies/planet/dist/tiles.html#pair), [a skip chain](https://splativerse.github.io/studies/planet/dist/tiles.html#skip) or [a splash](https://splativerse.github.io/studies/planet/dist/tiles.html#splash). **Next event** steps through the same kind. Select an impact on the geologic map to inspect its event. **Impact history** compares three elevations along the pointer row. Uncheck it for the parent and child section.

- At the [dusty crater](https://splativerse.github.io/studies/planet/dist/tiles.html#dust), open **Landform controls** and reduce **Crater sediment** to zero. The floor drops while the original strike stays put.
- At the [ice fracture](https://splativerse.github.io/studies/planet/dist/tiles.html#shell), compare the groove and banks with the ice weight in **Lithos**. The fractures can cross dry ground at any elevation.
- At [vent 57365](https://splativerse.github.io/studies/planet/dist/tiles.html#summit), compare the tile relief with the same site centred below at 1×, 6× and 90×. The planetary renderer fades the summit contribution according to an estimated pixel footprint. Tile elevations and the geologic map retain the full cone.

![One fixed vent at 28.2 km, 4.7 km and 314 m per pixel](examples/summit.png)

[Turn the moon](https://splativerse.github.io/studies/planet/dist/planet.html#moon) · [Saved planet](examples/moon.json) · [Both hemispheres](examples/moon.png) · [Data model and limits](TILES.md#surface-history)

Older v1 saves still open. New v1 exports use `Planet Lab`, `Planet Lab field` and `Planet Lab splats` as their tool identifiers. Regenerate terrain caches under the `planet-` keys. Existing standalone bookmarks redirect to the current pages.

```sh
./study planet --preset "Lunar highlands" --set impactDensity=500 --set craterletsPct=500 --preview out/dense.png
./study planet --preset "Dust plains" --set craterFillPct=0 --json out/unfilled.json
node planet/scripts/summit.js | magick ppm:- out/summit.png
```

## Geologic map

[Explore the map](https://splativerse.github.io/studies/planet/dist/tiles.html#geology) · [Saved planet](examples/landforms.json) · [Vector and tile API](TILES.md#seeded-landforms-and-vector-geology)

Select a feature to visit its terrain. Toggle plate contacts, coast, erosion, sediment fill, uplift, high ranges, gorges, vents and impacts. **Save GeoJSON** exports the complete vector map. Open **Landform controls** to vary the same processes at a fixed terrain seed.

![Seeded global survey with plate contacts, landform contours, impact centres and vents](examples/geology.png)

Compare the [fresh cone](https://splativerse.github.io/studies/planet/dist/tiles.html#volcano) with the [weathered cone](https://splativerse.github.io/studies/planet/dist/tiles.html#weathered). Try the [impact crater](https://splativerse.github.io/studies/planet/dist/tiles.html#impact) on an airless body or a [deep gorge](https://splativerse.github.io/studies/planet/dist/tiles.html#gorge). Vary **Local weathering** or **Feature seed** to hold the location and change the relief.

## Volcanic terrain and inland water

[Five volcanic fields](https://splativerse.github.io/studies/planet/dist/tiles.html#fields) · [Saved planet](examples/fields.json) · [Giant shield](https://splativerse.github.io/studies/planet/dist/tiles.html#shield) · [Individual vents](https://splativerse.github.io/studies/planet/dist/tiles.html#summit)

The five panels show actual terrain on one dry planet with land seed 29. Each panel fits the feature to the frame. The stepped plateau spans a much larger area than the peak field. In Geologist, use the vent menu to visit the IDs below. Move the pointer to compare the elevation sections.

![A summit basin with scattered cones, overlapping calderas, a stepped plateau, a long flood basalt flow and a broken peak with satellite cones](examples/fields.png)

| Site | Form | Reference for the shape |
| --- | --- | --- |
| 70000 | Summit basin with flank vents | [Newberry](https://www.usgs.gov/volcanoes/newberry/science/geology-and-history-newberry-volcano) |
| 70001 | Overlapping calderas on a broad rise | [Yellowstone](https://www.usgs.gov/observatories/yvo/news/where-volcano) |
| 70002 | Stepped plateau with incised sides | [Deccan Traps](https://indiageomorph.org/uploads/docs/IGI%209th%20ICG%20Field%20Guide_Deccan%20Inland_Joshi%202017.pdf#page=9) |
| 70004 | Stacked flows filling low ground | [Columbia River Basalt Group](https://www.usgs.gov/observatories/cvo/science/columbia-river-basalt-group-stretches-oregon-idaho) |
| 70003 | Broken mountain surrounded by small cones | [San Francisco volcanic field](https://www.usgs.gov/volcanoes/san-francisco-volcanic-field/) |

These are procedural interpretations. **Volcanic fields** adds up to five regions. **Giant shields** broadens up to three spreading centres. Adjust **Vent variety** to change the mix along plate contacts. **Feature seed** changes profiles while preserving the locations. The **Volcanic renewal** surface family draws all three controls.

![Giant shield with a partial escarpment and a section across the summit](examples/shield.jpg)

The grid isolates local volcanic relief on the Snow line planet, scaled by each vent's radius and nominal height. The first row shows a nearly circular cone, a caldera, a breached rim and a cone inside a caldera. The second begins with twin peaks, a fissure chain and a shield.

![Twelve vent profiles with the same lighting and no material colours](examples/vents.png)

```sh
node planet/scripts/vents.js --fields | magick ppm:- out/fields.png
node planet/scripts/vents.js | magick ppm:- out/vents.png
node planet/scripts/tiles.js --input planet/examples/fields.json --out field-survey --geology --surface --tile 3,14,20,11
```

[Open a crater](https://splativerse.github.io/studies/planet/dist/tiles.html#volcano) · [Inspect Lithos weights](https://splativerse.github.io/studies/planet/dist/tiles.html#materials) · [Lake](https://splativerse.github.io/studies/planet/dist/tiles.html#lake) · [Dry bed](https://splativerse.github.io/studies/planet/dist/tiles.html#dry) · [Spillway](https://splativerse.github.io/studies/planet/dist/tiles.html#overflow)

Choose **Plates and volcanoes** to add seeded cones and shields along moving plate boundaries. Try **Volcano** in the surface review, then switch between **Children** and **Lithos**. Move across the crater to see a tile address and the four material bytes. The [runtime tile example](TILES.md#runtime-surface-fields) queries the same location from a saved planet.

![Crater and volcanic apron in the Lithos placement view](examples/volcanic-materials.png)

## Follow the snow line

Compare [water snow](https://splativerse.github.io/studies/planet/dist/planet.html#snow) and [methane frost](https://splativerse.github.io/studies/planet/dist/planet.html#methane-snow) over the same relief. To sample your own planet, select a point on a globe and choose **Inspect 90 m deposits** under **Snow and ice**. See the [placement method, measurements and export format](SNOW-PLACEMENT.md).

On water worlds, cold exposed land fades from green to stone as latitude and elevation lower the estimated annual temperature. The preview blends these colours between 2 and 12 °C. Warm worlds can keep green polar lowlands. This palette leaves the snow and ice fields unchanged.

Open [Snow line](https://splativerse.github.io/studies/planet/dist/planet.html#deposits) or load the [saved planet](examples/snow.json). Both globes have the same coast, reservoir, seasonal heating and wind. A keeps the prescribed surface. B adds estimated snow and sea ice. White marks seasonal snow, blue shows snow surviving the modeled year and turquoise shows floating ice.

![Snow line at day nine with a paired cloud profile at site 100](examples/snow.png)

At **site 100**, switch between **Snow and ice**, **Precipitation** and **Weather**. At tick 64 the ground on B holds about 30 kg/m² of seasonal snow. Its cloud is shallower than A's. Press **+¼ year** to reach day 99. The snow has melted there and both sites now produce a forced layer. Return to tick 64 to repeat the comparison.

On a different water or methane world, **Match surfaces · deposits on B** copies B's mask to A. Choose **Estimate on both** to compare different surfaces under the same seasonal cycle. Change **Deposit seed** to move local patches while keeping the wind and terrain fixed. **Stellar heating**, **Axial tilt** and **Year (days)** change the cycle. **Prescribed only** switches off seasonal forcing and estimation.

```sh
./study planet --preset "Snow line" --preview out/snow.png --json out/snow.json --export field=out/snow.zip
./study planet --input out/snow.json --set layer=precipitation --preview out/precipitation.png
./study planet --input out/snow.json --set tick=784 --preview out/thaw.png
```

## Generate tiles on demand

[See Snow line from orbit](scripts/diffusion/README.md#snow-line-from-orbit) and compare Terrain Diffusion across a cube seam. The globe shows both hemispheres and links to the 90 m drainage studies.

Open the [interactive surface review](https://splativerse.github.io/studies/planet/dist/tiles.html) or choose **Geologist** in Planet Lab to inspect the current planet's B surface. Try **Coast**, then **Shoreline · L0** to examine the same spot at two scales. Switch on **Drainage** in the regional view to see potential flow paths.

![Snow line coast with a linked section, global locator and subdivision checks](examples/tiles.png)

[Standpoint and tile generation](TILES.md) explains the measurements and how to export a Bodies overview map, local height samples and surface worker requests from Node.

## Change the planet or just the weather

[Trades and westerlies](https://splativerse.github.io/studies/planet/dist/planet.html#trades) opens the wind map. Gold flows east and blue flows west. Under **Jets**, choose **Trades and westerlies** to expose **Counterflow**. Set it to zero to remove the prescribed westward component. Change **Rotation (h)** or **Radius (km)** and watch the latitude estimate. Gravity and pressure set the launch column within the range for the selected atmosphere.

**Next seeded planet** draws properties within the selected family. **Next seeded circulation** keeps those properties, the terrain and chemistry, and changes the weather. Both advance the seed by one. **Save planet** captures the actual settings. Changing the weather seed by hand repositions weather under the current controls.

## Follow a giant storm

Open [Narrow jets](https://splativerse.github.io/studies/planet/dist/planet.html#belts) and switch between Weather, [Wind trails](https://splativerse.github.io/studies/planet/dist/planet.html#rings) and Pressure and storms. Seed 1729 has a persistent oval called P1. Set **Persistent storms** to 0% to remove it or 100% to guarantee at least one. At the same tick compare **Oval spin** at +5, 0 and −5°/h. Look for the winds changing on opposite sides of the storm. **Ring exchange** changes how strongly neighboring jets interact. **Band mixing** changes the moisture structure.

![Narrow jets with two radii and two chemistry seeds](examples/belts.png)

The top row has an 18,000 km radius and the bottom row 70,000 km. Left and right use chemistry seeds 2 and 5, with the same weather seed. **Cloud tint** controls how much of the surrounding color reaches the bright clouds.

[Fast jets](https://splativerse.github.io/studies/planet/dist/planet.html#ice) starts at 9% **Band contrast**. Raise the slider to reveal the bands or switch to **Between decks** to fly below the veil. **Openings** changes the local density.

![The same ice giant at 100%, 40%, 9% and 0% contrast in reading order](examples/ice.png)

## Inspect a hurricane

[Open the hurricane example](https://splativerse.github.io/studies/planet/dist/planet.html#hurricane) or load the [saved planet](examples/hurricane.json). Pick an H or L on either globe to track a system. A shows signed pressure anomalies and B shows gradient magnitude. The detail view follows B and samples the eye more finely than the global grid. **Forced low #** intensifies an eligible V slot. Zero disables the local profile. Eye diameter and wind radius are independent percentages of planet radius. **Spiral arms** at Auto blends neighboring counts as spin changes.

![Pressure contours, gradients and the eye of low V2 over warm liquid](examples/pressure.png)

## Local commands

Run from the repository root with Node 22+ and the [Studies CLI](../cli/README.md).

```sh
npm ci --prefix atmos
npm ci --prefix planet
npm test --prefix planet
npm run build --prefix planet
./study planet --preset "Mixed coast" --seed 1729 --set tick=64 --set site=152 \
  --json out/world.json --preview out/coast.png --export picture=out/globe.png \
  --export rightSite=out/cell.json --export field=out/field.zip
./study atmos --input out/cell.json --preview out/parcel.png
./study planet --input out/world.json --set layers=1 --preview out/lower.png
./study planet --preset "Wide belts" --set latitude=90 --set layer=wind --preview out/pole.png
./study planet --preset "Wide belts" --set linked=false --set latitudeB=90 --set layer=wind --preview out/polar-comparison.png
./study planet --input planet/examples/hurricane.json --export field=out/storm.zip
./study planet --preset "Narrow jets" --press varyPlanet --json out/giant.json
./study planet --preset "Fast jets" --set bandContrast=9 --preview out/ice.png
node planet/scripts/giants.js
node planet/scripts/timing.js
node planet/scripts/measure.js
```

The small transparent PNG uses the right planet and the same weather renderer as the gallery. The ZIP contains physical grids, site IDs and local Atmos recipes for both sides. Generate a native upper-layer test with the [Vulkan workflow](../vulkan/ENGINE.md).

```sh
node vulkan/compare.mjs planet --seed 1729 --js-only --out vulkan/build/planet-js
node vulkan/compare.mjs planet --target vulkan/build/planet-js --out vulkan/build/planet-gpu
node vulkan/engine.mjs planet --seed 1729 --check
```

## Watch swell arrive in calm air

Choose **Mixed coast** and **Wind sea and swell**, then press **Compare exposed and sheltered**. This copies B's surface to A and shelters B from local wind. Both globes receive the same offshore weather. Press **Play** or jump to a tick. At site 152, try lowering **Swell input** to zero. Only the exposed side should still have waves.

![Matched coasts under the same offshore winds, with only B sheltered](examples/waves.png)

Amber indicates local wind waves and turquoise indicates incoming swell. Arrows show the net direction of swell energy. Click water to inspect a local profile. Increase **Shelf depth loss** to see how shallow water changes the outgoing power. **Hydros JSON** opens that site's local experiment in the [Swell lab](https://splativerse.github.io/studies/hydros/dist/hydros.html). The [field notes](STUDY.md#wind-sea-and-swell) describe the separate regional and local scales.

```sh
./study planet --preset "Mixed coast" --set layer=waves --set left=mixed --set shelter=100 \
  --set site=152 --preview out/waves.png --export rightSite=out/calm.json --export field=out/waves.zip
./study hydros --input out/calm.json --export report=out/swell-budget.json
```

## Fly between the clouds

![Upper streaks and the middle cloud deck on Fast jets](examples/flight.jpg)

Choose **Fast jets** or **Wide belts**, then select **Between decks** in the display menu. Press **Play** to fly at a fixed weather tick. Adjust **Look up / down**, **Openings** and **Relative height**. Lightning is optional and starts off. **Display gain** brightens the view without changing the [night limit](STUDY.md#light-and-the-descent-limit).

```sh
./study planet --preset "Fast jets" --set layer=deck --view sky --preview out/deck.png
./study planet --preset "Wide belts" --set altitude=-600 --set layer=deck --preview out/night.png
```

## Send a local volume to Ray

Choose a cloudy site in B and press **B · cloud splats ZIP**. In **Between decks**, the button saves the two local layers separately. Both exports use [unlit Gaussian extinction](STUDY.md#cloud-splats). The flight renderer itself still samples the reference density.

```sh
./study planet --preset "Mixed coast" --set site=152 --export splats=out/parcel.zip
./study planet --preset "Narrow jets" --set gaps=72 --set flight=5 --set layer=deck --export splats=out/decks.zip
```
