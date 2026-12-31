# From Standpoint to a surface tile

[Tile source](src/tiles.js) · [Seeded planet](examples/snow.json) · [Subdivision and replay tests](test/tiles.test.js)

Generate a map, a shoreline tile, an inland tile and a coarser survey from the same saved Planet Lab planet. Run from the Studies root with the Planet Lab and Atmos dependencies installed. Choose a fresh output directory.

```sh
node planet/scripts/tiles.js --input planet/examples/snow.json --out snow-survey \
  --heights --tile 4,29555,32768,0 --tile 4,32768,32768,0 --tile 4,4096,4096,3
```

The source samples the **B** surface. The Standpoint map and the tiles are two views of one continuous field. Simplified borders on a map cannot recover a river, shoreline or ground height at walking scale. Request the underlying field at the desired coordinates.

## Visual review

Open [Surface review](https://splativerse.github.io/studies/planet/dist/tiles.html) locally. Click the world map to jump to a region, then click the terrain to zoom or use the slider to keep the same target. Move across the terrain to compare the child profile with the dashed parent profile. The map shows the heights used for the Standpoint export before sea masking and rounding. The terrain uses adaptive colors and hillshade. Lithos shows material weights on the same surface. Final placements and Ray shading are outside this view.

The four reference buttons use fixed coordinates chosen on **Snow line**, land seed 27. Other planets can have different terrain at those coordinates.

- **Coast** spans about 1,251 km. **Shoreline · L0** covers 1.22 km around the same target. At that scale the shoreline looks nearly straight and the largest new height offset is just 1.8 cm. The coast still needs local detail.
- **Uplands** shows inland relief. **Cube seam** unfolds the +Y and +X faces across the gold line. The right half uses the neighbouring face's rotated samples.
- **Drainage** shows local water and exposed beds on mixed water worlds. Curved river guides appear at L9 and coarser. Other supported surfaces retain the coarse receiver arrows.
- **Difference** shows child heights relative to bilinear interpolation of the parents. Teal means higher and amber lower. The readout reports the largest absolute offset at any vertex. **Inherited heights** compares only the 49,601 coincident vertices, while **Shared edges** compares duplicates between adjacent tiles at each level. **Regenerate** creates a fresh source and compares both assembled grids exactly.

## Plates and erosion

Open the [plate terrain review](https://splativerse.github.io/studies/planet/dist/tiles.html#plates). **Geology** switches between the original geography and the reconstruction. Use **Coast** or **Cube seam** for the corresponding seed 27 locations. The reconstruction has its own reference coordinates since it moves the coast. Select a point on the map to hold an arbitrary location across changes.

1. [Geology](src/geology.js) seeds 18 plate centres, rotation vectors and elongated regions of buoyant crust on the sphere. It projects relative motion onto the normal between nearby plates. Closing boundaries raise mountain belts and depress adjacent forelands. Spreading lowers continental rifts and raises submarine ridges. The rotation vectors describe a static scenario. There is no time integration of continental drift.
2. A sea level estimated from 16,384 equal-area samples sets the target area before erosion. Regional height depends on uplift, crust age, plateau extent, shelf depth and local texture. Local peaks can exceed the relief setting and deposition can move the final shoreline.
3. A priority flood on 192 × 192 cells per face routes potential drainage over bedrock. Eight-way neighbours fold across the cube with no diagonal at corners. Valleys under filled depressions take precedence over cell IDs at equal spill height. One pass uses contributing land area and slope to estimate incision. It transports sediment volume downstream, deposits some in low-gradient valleys and at outlets, and accounts for the rest as export. The volume budget applies to the routing mesh. The mouth footprint uses mean cell area. This is an illustrative transport rule with uniform runoff potential.
4. Shared vertex averages and interpolation carry the signed change onto the continuous surface. Samples add finer hills in body coordinates. The [weather grid](src/inputs.js) samples this geography before tile detail. The existing 64 × 64 per-face survey graph then routes over final ground for tile references. Its IDs and receiver paths are independent of the finer bedrock graph.
5. Optional [Terrain Diffusion](scripts/diffusion/README.md#plates-and-drainage) receives the revised signed elevations. The six-face guide modulates procedural detail. The two local predictions are independent fixed windows. Their local catchments cannot recover upstream flow outside the window.

Use `geology: "plates"` with `tileSource` or [the saved example](examples/plates.json). Cache keys start with `planet-plates-v1`. Orbis uses `planet-ground-v1` and volcanic terrain uses `planet-volcanic-v1`. The plate model does not require any checkpoint.

## Seeded landforms and vector geology

[Explore the vector map](https://splativerse.github.io/studies/planet/dist/tiles.html#geology) · [Planet recipe](examples/landforms.json) · [Terrain processes](src/landforms.js) · [Survey code](src/geologic-map.js) · [Verification](test/landforms.test.js)

Choose a plate geology on a solid world and expand **Landform controls** in the tile review. The main study saves the same controls in planet JSON. **Next seeded planet** draws the new parameters on plate worlds. **Next seeded circulation** leaves them alone. Previous recipes use zero for all new strengths and keep their terrain keys. The original Orbis and pressure decks skip the passes.

The terrain seed places continental blocks, contacts, vent centres and impact centres. The independent 32-bit feature seed varies local wear, rim detail, canyon width and incision without relocating the original centres. Raising impact density retains the existing impacts. The two seeds and recipe apply across all levels. Active controls append a `landforms-v1` suffix to the terrain key.

| Integer control from 0 to 100 unless marked | Effect on the shared surface |
| --- | --- |
| `upliftPct` | Broad uplift of continental interiors guided by crust age and regional variation. |
| `superUpliftPct` | Extra relief concentrated in high, convergent ranges. Weak or spreading contacts receive none. |
| `basinPct` | Subsidence in lowlands and forelands with partial sediment infill. This contributes to Lithos sediment independently of whether water collects. |
| `marginPct` | Retreat near exposed shores and deposition offshore based on the proportion of nearby ocean cells in the original survey. |
| `gorgePct` | Incision along up to 64 steep reaches with contributing area. Rounded paths, changing width, narrow floors and talus break up the original grid. Requires a land and sea drainage graph. |
| `impactDensity` | 0–500. Four primary events per step. Bowls have raised rims and outer ejecta. Larger impacts may have central peaks. Dry bodies limit excavation using local bedrock height. |
| `wearPct` | A seeded fraction of the maximum wear per cone or impact. Incises the flanks unevenly, lowers sections of rim and adds material to aprons or bowl floors. |

These are static shape rules. The original bedrock erosion budget excludes the added cuts, uplift and sediment. The weather boundary and the final surface drainage sample the modified terrain. The target ocean percentage applies before changes to the coastline. A steep original reach can cross finer relief. The model has no erosion clock, hydraulic solver or reconstruction of planetary history.

```sh
node planet/scripts/tiles.js --input planet/examples/landforms.json --out geology-survey \
  --geology --surface --tile 5,32,327,7 --tile 5,16,163,8
```

```js
import { readFileSync } from 'node:fs'
import { tileSource } from './planet/src/tiles.js'

const { params } = JSON.parse(readFileSync('planet/examples/landforms.json'))
const source = tileSource(params)
const tile = source.geologicMap(5, 32, 327, 7)
const world = source.geologicMap()
const surface = source.surfaceTile(5, 32, 327, 7)
```

The CLI writes `geology.geojson` and one `.geojson` per requested address. Omit `--tile` and `--surface` for a vector-only build. **Save GeoJSON** exports the complete survey, including layers hidden in the browser. The map itself draws the features as SVG. Select a layer name to hide or restore it. Hover over a feature for its properties or select a location to inspect the underlying terrain.

- Points retain vent and impact IDs. They include physical dimensions, wear and either the plate pair or central peak flag. Gorges export their guide lines and nominal half-width and depth. Local wall variation is evaluated by the surface sampler.
- The 72 × 72 survey per face bisects plate contacts and contours the final shoreline, 500 m of broad uplift, 750 m of extra mountain uplift, 200 m of fill and 50 m of margin erosion. Regional contours can miss small features. Vertices join across rotated charts. Paths crossing the antimeridian split into multiple line strings.
- Coordinates are body-fixed longitude and latitude in degrees, with +Z at zero longitude and +Y north. The collection stores the body's radius in metres. Use the host planet for distances. The example rounds coordinates to seven decimal places for repeatable interchange. This precision does not indicate survey accuracy.
- The source builds one global index on demand. A tile query returns whole candidate features that may overlap the tile or its conservative bounds. Clip downstream and deduplicate by terrain ID, map revision and feature ID. Contour IDs apply within one recipe. Selection does not require a parent tile, a climate solve or a rendered image.
- The example yields 931 features. A local Node run built the map in 298 ms after source initialization and queried 10,000 random addresses across levels 0–11 in 41 ms. A second run with land seed 381 and a 2,575 km radius returned 989 features. These timings exclude file output, local terrain, material generation and rendering.

## Surface history

[Family ranges](src/histories.js) · [Impact profiles](src/impacts.js) · [Fracture paths](src/fractures.js) · [Tests](test/impacts.test.js)

`varySurface({...params, surfaceFamily: 'ice'}, featureSeed)` resolves a complete recipe. Choose `mixed`, `cratered`, `dust`, `volcanic` or `ice`. The specialised draws use plates, with vents enabled for volcanic renewal. Override the geology or mix controls afterward. Pass the resolved recipe to `tileSource`. The terrain cache key includes the numeric controls, with an additional `impacts-v1` suffix when any new process is enabled. The family label does not change sampled heights.

The plate field supplies geographic structure even on worlds with no liquid. With `coverage: 0` or `medium: 'none'`, dry elevations are positive above a reference datum. River routing and surface water are absent. Changing the liquid budget preserves plate membership and the broad basin mask. It changes the height reference, floor targets and erosion. **Dry land** on one comparison side just masks that side's liquid. Use zero coverage for a dry world.

| Control | Effect |
| --- | --- |
| `deepBasinPct`, `basaltPct` | Overlapping broad lows follow the plate field. Raised shoulders contribute to signed `depressionM`. Positive `basaltM` fills lows, suppresses fine roughness and contributes volcanic material. |
| `impactDensity`, `craterletsPct` | Integer 0–500 each. Four primary events and twenty independent small craters per respective step. Increasing either keeps previous site IDs and locations. |
| `impactVariety` | Up to 60% of primary events draw an elongated strike, pair, declining skip chain or lobed ejecta with satellite pits. Splash is a shape approximation. |
| `preImpactPct`, `postImpactPct` | Pre-strike terrain relaxation and subsequent wear of the combined ground and crater. Each group shares seeded relative age and wear fractions. These have no calibration in years. |
| `craterFillPct` | Sediment accumulates below a local floor target in older bowls. `craterSedimentM` is already included in `postImpactM`. |
| `ventVariety` | Zero retains the original cone and shield profiles. Positive values use the [composite profiles](src/edifices.js). At 100, 80% of the seed interval selects calderas, breaches, resurgent cones, twins or fissures. Some of the remaining cones and shields stay nearly circular. |
| `provincePct` | Each 20 percentage points, rounded up, adds one regional field, capped at five. Each site samples 64 potential centres and favours high crust away from active contacts. The feature seed selects a form without replacement. The basalt profiles apply four or seven overlapping flows, limited by local ground height. |
| `shieldPct` | Scales the extent and rise of the three largest spreading shields. Arc distance controls the base, with support up to 0.22 radians. Partial flank failures create scarps. A seeded 25–37° repose angle shapes loose debris at the foot. These are illustrative values. See [ESA on Olympus Mons flank collapses](https://www.esa.int/ga/articles/about-us/directorates/science/mars-express/landslides-at-the-foot-of-olympus-mons). |
| `resurfacePct` | On volcanic terrain, `blanketM` extends to four cone radii. Local cover thickness and age attenuate older strikes. Newer impacts can remain visible inside a covered plain. |
| `shellPct`, `fracturePct` | Static ice material on solid ground and up to 200 groups of curved fractures. Each line cuts a groove with flanking banks. Signed `fractureM` adds to terrain independently of rivers or seasonal snow. |

The [three surveys](examples/impact-density.png) use the same seed and camera. Major and minor controls of 100/85, 300/300 and 500/500 give 2,419, 8,104 and 13,564 records including linked sites and buried centres. On one local Node run, preparing the field took 0.16, 0.41 and 0.72 s. Rendering the first 480-pixel disc took 0.51, 0.81 and 1.20 s. An adjacent view with cached patches took 0.38, 0.48 and 0.59 s. These figures measure the JavaScript prototype only.

Each touched strike caches a fixed 17×17 tangent patch, or 9×9 for small events. Five relaxation passes precede the strike and four follow it. `source.geologyAt(up)` on plate terrain gives the pre-strike host in metres. Geologist draws `hostM + preImpactM`, then adds `strikeM`, then `postImpactM`. The latter three terms sum to `impactM`. All precede incision, fracture relief, datum clipping and tile detail. Overlapping contributions add independently on the shared host. There is no chronological excavation of earlier craters, sediment mass budget, tidal stress solver or atmospheric entry model.

GeoJSON impact properties include `event`, `member`, `style`, direction `along` in body coordinates, `age`, `pre`, `post` and centre burial fraction `buried`. Event roots have member zero. Identify sites by body, recipe revision and feature ID. The vector survey also exports broad basin, basalt and volcanic sheet contours and grouped fracture lines. Surface tiles include nearby `fractures` and sparse change planes. The following example includes a linked site from a group crossing cube charts.

```sh
node planet/scripts/tiles.js --input planet/examples/moon.json --out moon-survey --geology --surface --tile 4,36,63,10
```

## Runtime surface fields

[Volcano](https://splativerse.github.io/studies/planet/dist/tiles.html#volcano) · [Lithos weights](https://splativerse.github.io/studies/planet/dist/tiles.html#materials) · [Closed lake](https://splativerse.github.io/studies/planet/dist/tiles.html#lake) · [Exposed bed](https://splativerse.github.io/studies/planet/dist/tiles.html#dry) · [Spillway](https://splativerse.github.io/studies/planet/dist/tiles.html#overflow) · [Replay tests](test/surface.test.js)

Use one source per planet recipe. The source constructs its global guides once and retains no tile history. Request any tile directly. No ancestor, sibling, image or learned checkpoint is needed.

```js
import { preset } from './planet/src/model.js'
import { tileSource } from './planet/src/tiles.js'

const planet = { ...preset('Snow line'), geology: 'volcanic', landSeed: 27 }
const source = tileSource(planet)
const child = source.surfaceTile(5, 32, 327, 7, 64)
const parent = source.surfaceTile(5, 16, 163, 8, 64)
const crater = source.sampler(64)(source.vents.find(v => v.id === 60014).up)
```

The arguments match `tile`. The browser shows the address under the pointer in face,x,z,level order. To capture the same pair from the [saved planet](examples/volcano.json), choose a fresh directory.

```sh
node planet/scripts/tiles.js --input planet/examples/volcano.json --out volcano-survey \
  --surface --tile 5,32,327,7 --tile 5,16,163,8
```

The CLI keeps the ordinary tile and Ray request unchanged. It adds a `.surface.json` sidecar and a raw `.rgba` texture per tile. The ordinary tile JSON already holds the heights. [The runtime call](src/surface.js) returns the following together.

| Field | Meaning |
| --- | --- |
| `heightM` | Float32 signed ground in metres. The same samples as `tile`, including raised cones and craters. |
| `depthM`, `basinId` | Float32 inland water depth above ground and Int32 basin bottom node ID. A value of −1 means no inland footprint. Exposed beds have an ID and zero depth. The ocean uses signed ground separately. |
| `bodies` | Referenced basins with floor, water level and spill elevation in metres. Kinds are `dry`, `lake` and `overflow`. |
| `materials` | Linear RGBA8 weights for volcanic rock, basement, sediment and ice, in that order. Each vertex sums to 255. Alpha carries data. Avoid sRGB conversion and alpha premultiplication. |
| `channels` | Regional river candidates. Evaluate the cubic on `a,u,v,b` and normalize to the sphere. `km2` is nominal upstream area. |
| `changes` | Sparse Float32 grids in metres. Absent channels are zero. Uplift, orogen, fill and lava add height. Subsidence and incision are positive magnitudes to subtract. Margin and impact are signed. They precede the final wet mask and fine detail. |
| `impacts`, `gorges` | Indexed records for impact profiles and gorge paths in body coordinates. |
| `vents` | Nearby volcanic centres with unit direction, plate IDs, radius in metres and nominal relief. Rim is a fraction of radius. A `province` has one plate and ID 70000–70004. A contact has two plates. Optional `form`, `round`, `heading` (radians), `lobes` and `shield` describe the profile. |

Add `provinceM` for regional deposits and `shieldM` for shield bases to the local `lavaM` and regional `blanketM` terms. The diagnostic `talusM` is already included in `shieldM`. All are in metres. A lobe stores tangent offsets and radius in fractions of the parent radius, then a fraction of nominal height for rise or caldera collapse. GeoJSON exports a point per parent. Use the seeded sampler for the detailed footprint. The field estimates accumulated thickness without solving eruption timing, connected lava routing or mass conservation.

All grids have 65 × 65 vertices with x fastest and row zero at minimum z. RGBA uses 16,900 bytes. Shared edges rotate with the cube chart. Descending one level doubles the sample density and preserves inherited vertices. For arbitrary body directions, acquire `source.sampler(tick)` once and call it with unit vectors. Passing null for tick skips seasonal and prescribed ice. The annual water guide remains available.

Curve and vent lists are conservative neighbourhood queries. The same feature can appear on both sides of a seam even when its centre lies elsewhere. Clip to the tile and deduplicate by feature type and ID within the planet revision. Treat feature records as read-only. Keep the full planet settings, terrain and surface revisions, tick and address in a surface cache key. Ground identity alone cannot distinguish precipitation or snow. The optional postprocess uses `planet-volcanic-v1` and the surface fields use `planet-surface-v1`.

### How the layers interact

- [Volcanoes](src/volcanoes.js) bisect crossings between plate IDs on a fixed sphere survey. Relative motion and a regional seed bias placement. Closing contacts favour cones and spreading favours shields. The land seed sets the network, radius and peak relief bound its scale, and sea level determines exposure. The crater, flanks and apron modify ground after the sediment pass and before the weather grid and final drainage. This is a static terrain recipe. Local weathering can rework the cone without simulating individual eruptions.
- [Surface drainage](src/rivers.js) follows an irregular 163,842-node sphere over finished heights. On open slopes it selects steep descent per chord distance. Flood routing supplies the spill paths in depressions. Eight evenly spaced weather snapshots estimate the annual supply on B. The model counts snow as eventual runoff. Temperature, latitude, elevation and stellar heating set a relative drying cost. Only full basins pass excess downstream. Closed catchments terminate at the low point. The local shoreline compares sampled ground to a common level within the coarse footprint. Dry floors increase sediment weights.
- Curves preserve network junctions and clip wet endpoints. The nominal routing pitch is about 56 km at Earth's radius. Curves can cross finer ridges. They supply regional guidance without carving local riverbeds. The existing erosion budget and 64² per-face survey IDs remain separate. The inland layer currently requires a water world with both land and ocean. It does not feed the new lakes back into Hydros, weather, Ray requests or the ocean mask.
- The [Lithos](../lithos/src/model.js) channels suggest placements. Lava thickness and rifting favour Basalt, Andesite or Scoria. Exposed basement favours Granite or Gneiss. Sediment gain, low shorelines and basin floors favour Sandstone or Salt. Snow and sea ice cover the substrate at the requested tick. The host chooses recipes for local chemistry, population IDs and rendering. These weights are heuristic, with no mineral survey or native engine integration.

For the saved volcanic planet a local Node run took 0.37 s to construct the source and 2.48 s for the first surface query including annual drainage. The median for 36 distinct L7 tiles around the crater at tick 64 was 9.2 ms. The timing excludes file output, the browser, rendering and the separate Ray survey. Keep the source alive across queries and prime it away from the render thread.

## Learned terrain

The [Terrain Diffusion comparison](scripts/diffusion/README.md) tests drainage-dependent shelves, raw 90 m terrain, a fixed shore and six coarse faces with procedural detail. The default tile source remains independent of model weights.

## On demand

```js
import { preset } from './planet/src/model.js'
import { tileSource } from './planet/src/tiles.js'

const source = tileSource(preset('Snow line'))
const coast = source.tile(4, 29555, 32768, 0, 64)
const later = source.tile(4, 29555, 32768, 0, 784)
const parent = source.tile(4, 14777, 16384, 1, null)
```

Arguments are face, x, z, level and absolute three-hour tick. Omit the tick for the saved time or pass null to skip weather. The source retains the global drainage guide and one weather epoch. It keeps no tile history. Frame construction uses Planet Lab's bounded caches. A camera change or weather seek cannot move ground samples.

Use the body identity, `terrainId`, face, level, x and z to cache static terrain. Include the saved weather, surface and season settings, model revision and absolute tick when caching climate. `terrainId` identifies the Studies ground recipe. The host owns the body, generation revision and population IDs.

## Two consumers

| Output | Interpretation |
| --- | --- |
| `standpoint.heights` | Bodies `regions BODY --heights FILE` input. 720 × 360 half-degree cell centres, south to north, starting at 179.75° W. Signed whole metres, −32768 for sea, delta encoded with the two byte planes compressed together. Bodies computes the map classes and contours using its own climate. |
| `face-x-z-level.json` | 65 × 65 row-major float32 vertex heights in metres, encoded as JSON numbers. Sea level is zero. Includes the address, terrain revision, clock, 64 coarse drainage references and 64 atmospheric samples where available. |
| `face-x-z-level.request.json` | One JSON line for a compatible Bodies `looks --surface-worker` resource. Level zero has the 64 cells, 36 surrounding samples, four edge heights and twelve intervening heights per cell. Levels 1–9 request representative woody cover. Higher levels are Studies overviews only. |
| `basins.json` | One optional global graph, shared by every page. The sample index is `(face × width + z) × width + x`. Follow `receiver` to −1 at the sea. `outlet` gives that terminal index directly. `spillM` is the level needed to escape a depression. `areaM2` accumulates contributing land area. |
| `planet.json` | Resolved Planet Lab parameters for replay, including independent land, weather and deposit seeds. |

The [tangent cube](src/cube.js) follows Bodies' `sample/cube_grid.h` and Ray's `RegionCache::samplesFor`. Face order is +X, −X, +Y, −Y, +Z, −Z. Rows advance along local +z and columns along +x. Bodies longitude zero is +Z, east towards +X. Exchange X and Z when querying Studies. A level-zero face spans 65,536 pages along each axis. Level L covers 2ᴸ pages per axis, up to a whole face at level 16. Children of (x,z,L) use (2x+i,2z+j,L−1) for i,j in {0,1}. Adjacent pages share the outer vertex row. The halo follows the owning face, including a harmless repeated corner where three faces meet.

Each worker cell has a body-fixed unit direction, ground metres, sea level metres, estimated grade and wet fraction across the centre and four edge taps. Grade comes from the two local height differences with the chart's physical spacing and skew. Footprints change with level, so coarse survey centres and wet fractions can differ from the finer surveys. Coincident height samples agree exactly. A renderer still needs to stitch different mesh levels.

## What drives a tile

- By default Orbis supplies the waterline and broad relief. The prototype tapers relief at the coast and adds bounded, seeded detail in body coordinates. A synthetic seafloor and a 1 cm separation around zero keep wet and dry samples distinguishable. The static surface is an illustrative refinement of the globe. A fixed coast remains under floating ice. Pressure decks have no ground tiles.
- [Potential drainage](src/basins.js) uses a priority flood over 64 × 64 cells per face with four connected neighbours, spherical cell areas and stable tie breaking. The Snow line graph has 148 receiver links crossing face boundaries. The full 24,576-cell graph is generated once, even for a single requested shore. Dry, fully wet or unresolved seas omit this guide. A coarse cell can span both sides of a finer coastline. Keep its ID as regional context. Detailed river paths, sediment, tectonic history and constrained erosion remain open.
- Each climate sample contains live rain and snow rates in kg/m²/day, upstream moisture supply, floating ice and, when enabled, estimated snow mass and annual minimum in kg/m². These samples retain the resolution of the regional Planet Lab model. Airless terrain omits climate. The current worker consumes the seven ground inputs and uses its own climate and life providers. The climate and drainage arrays are separate Studies outputs.

## Local verification

Using the local Modules Bodies build with system 17305, p2 as a **protocol fixture**, `regions` returned 255 fine coast polylines and 44.283% mapped sea for Snow line. The surface worker returned 3,740 placement records on the shoreline page, 530 inland and 384 in the level-three survey. Two fresh worker processes returned identical bytes on each of those requests and on the rotated seam pair (2,65535,123,0) and (0,65412,0,0). The host body has different properties from Snow line. This tests the input formats and repeatability. Neither Navigator nor Ray has switched terrain sources.

With a matching Modules build and the commands above, set `BODIES_BIN` to the directory containing system, regions and looks. Set `SURFACE_RESOURCE` to a compatible living surface.json from that build.

```sh
"$BODIES_BIN/system" 17305 --with climate --with biosphere \
  | "$BODIES_BIN/regions" p2 --heights snow-survey/standpoint.heights > snow-survey/map.json
"$BODIES_BIN/looks" --surface-worker "$SURFACE_RESOURCE" < snow-survey/4-29555-32768-0.request.json
```

On one local Node 26.14 run the source took 13 ms to initialize, the drainage graph 35 ms and the first weather frame with one tile 461 ms. The next 100 level-zero requests along +x at the same tick took 2.5 ms median and 4.2 ms p95 per tile. These measurements omit serialization, the worker, graphics and storage. The tests cover exact parent samples, rotated seams, all cube corners, restart, changed scale and terrain seed, distant fractional time and map decoding.
