# Snow placement at 90 m

Planet Lab estimates how much solid material reaches land and survives the modeled year. The local placement experiment asks where that supply might settle within a terrain chart. Splativerse can sample the resulting fields and add finer variation during subdivision. The experiment runs entirely in JavaScript, with no weights to load.

## Inspect a planet

Open [water snow](https://splativerse.github.io/studies/planet/dist/planet.html#snow) or [methane frost](https://splativerse.github.io/studies/planet/dist/planet.html#methane-snow). Under **Snow and ice**, the two example buttons reset the weather and terrain to controlled cases. The fixed coast uses 1024² samples across 92.16 km. The examples have different chart centres, so several climate variables change together.

For a live 256² chart across 23.04 km, select a point on either globe and choose **Inspect 90 m deposits**. Without a selection the chart follows the centre of B. This uses the procedural tile source with the planet's current terrain controls, including remixed relief. The separate Geologist coast patch stays in Geologist. Both chart modes exclude height ≤ 0 and omit inland pool and river masks.

Move over either map to inspect the same cell on both. **Persistent only** changes the right map. **+¼ year** advances the season, or enter an exact tick. Placement uses discrete snapshots with playback disabled. **Save planet** includes the terrain choice and persistent toggle. **90 m deposits ZIP** contains the local grids. **Field ZIP** still exports the global atmospheric fields.

```sh
./study planet --press snowWater --preview out/water.png --export snowZip=out/water.zip
./study planet --press snowMethane --set snowPersistent=true --json out/methane.json
```

## Compare the same relief on two worlds

From the repository root, use a new directory for each case.

```sh
node planet/scripts/snow.js --case water --seed 1729 --tick 64 --out snow-water --bench
node planet/scripts/snow.js --case methane --seed 1729 --tick 64 --out snow-methane --bench
node --test planet/test/snow-placement.test.js
```

Open either output's `index.html` locally. The left map always shows the current regional supply. The right toggles between total placement and its persistent component. Move over either map to read all three quantities at the same cell. The maps within each pair share a scale. Check the legend before comparing brightness across worlds. The viewer quantizes values for display.

Both cases reuse the raw signed [coast relief](examples/coast-90m.json) and exclude heights at or below zero. This deliberately holds the terrain fixed as the atmosphere changes. The climate's own coarse geography can differ from the local mask. The water case cools Snow line to temperature setting 2 with insolation 100. The methane case moves the chart to 35° N on Methane lakes with temperature setting 10 in the study's thermal coordinate. The `--seed` option sets the weather seed. The cached terrain, land and deposit seeds stay fixed.

At tick 64 with seed 1729, `--case warm` (stock Snow line), `dry` (cooled, zero humidity) and `airless` (Lunar highlands) give zero supply on this chart. That last case checks for accidental atmospheric snowfall. An airless body's surface frost would need its own source and loss model.

## What varies by body

1. [Regional deposits](src/deposits.js) supply water or methane mass from eight seasonal weather samples on a 128 × 65 grid. The climate provider owns phase, available material and melt. A missing source leaves the chart empty.
2. [Retention](src/snow-placement.js) weights relative elevation, slope, local hollows, pole-facing exposure and downwind shelter. Wind points east and south in m/s. Gravity is in m/s². The shelter term scales with wind speed squared divided by gravity and pitch. The fixture uses one chart-centre wind at tick zero and a signed latitude and tilt proxy for illumination. The height and hollow scales (420 m and 35 m) and mobility (1) are adjustable visual assumptions shared by these examples. They have no calibration for methane.
3. Each dry sample splits its mass among four overlapping budgets spaced 128 cells apart. Each budget returns its mass in proportion to supply times retention. The persistent component and seasonal excess use separate budgets. This preserves both totals over nominal 90 × 90 m cells, keeps the persistent component within the total and leaves zero-supply and wet samples empty. The budgets can span an inlet. They approximate redistribution without tracing transport paths.

A new condensable needs its own source, phase and stability rules. Only the placement step is reusable without them. An Earth station model should never decide the presence of volatiles on another body.

## Sampling and caching

`manifest.json` records the recipe, forcing, axes, nominal totals in kg and file digests (browser digests require Web Crypto). Each grid is a square row-major little-endian float32 array, north to south and west to east. Heights are signed metres. The other fields are kg/m².

| File | Meaning |
| --- | --- |
| `heightM.f32` | Fixed terrain control |
| `regionalKgM2.f32` | Supply sampled on eligible land before redistribution |
| `snowKgM2.f32` | Current total on land |
| `persistentSnowKgM2.f32` | Portion from the regional annual minimum, already included in the total |

Body axes use +Y north, +Z at longitude zero and +X east. Dot the unit direction with the east, north and centre rows of `axes` to obtain x, y and z. For z > 0, the pixel address is `(width - 1) / 2 + atan2((x, -y), z) * radiusKm * 1000 / 90` componentwise. Reject addresses outside the chart. Respect the wet mask after interpolation.

For an agreed survey, pass its final heights and wet classification after drainage. Cache the preference by algorithm revision, chart and terrain identity, pitch and forcing. Cache resulting fields separately with the wet mask, material and both climate inputs including season. The two placed fields occupy 8 MiB per fixed chart or 512 KiB per live chart.

```js
import { retention, placeSnow, snowPage } from './src/snow-placement.js'

const preference = retention(heightM, n, forcing)
const placed = placeSnow({ n, wet, mass, persistent, preference })
const page = snowPage(placed.snowKgM2, n, 64, 128) // 65 × 65 samples
```

For overlapping charts registered on the same finite 90 m grid, use [surveySnow(n, charts, forcing)](src/snow-survey.js) with the [common frame](GEOLOGIST.md#registered-surveys). Supply `heightM`, a 0/1 `wet` mask, `mass` and `persistent` in kg/m². It assembles each sample once, computes the common elevation datum and six-sample terrain stencil, then shares the two budgets across the survey. Call `.page(frame)` for either orientation. [Tests](test/snow-survey.test.js) compare both fields to the single-domain result, reverse chart arrival, rotate the seam and check both totals within 10⁻⁶ relative error. Arbitrary projected charts still need registration. The browser continues to use one chart at a time.

## Two separate performance questions

**Is the Earth station reader worth running?** On Cube, 11,448 development station-months from 2023 with seed 1729 gave the following results. The target was the fraction of reported days with positive snow depth. Error is mean absolute error in percentage points. Timing covers one resident batch on one CPU thread in PyTorch 2.7.1, alternating evaluation order for 200 iterations after 40 warmups.

| Estimator | Median ms | p95 ms | Error |
| --- | ---: | ---: | ---: |
| Linear ramp from −3 to +3 °C | 0.043 | 0.044 | 2.38 |
| Neural reader only within ±3 °C, threshold elsewhere | 0.229 | 0.238 | 2.49 |
| Neural reader everywhere | 1.209 | 1.253 | 3.22 |

Only 694 months were in the transition band. The selective reader also failed to beat the controls consistently across 2024 and 2025. Keep the simple baseline for that task. These tests provide no spatial accuracy estimate at 90 m and no comparison to a full physical climate solver.

**How expensive is local placement?** Representative local Node 26.14 CPU results below are milliseconds per 1024² chart except the last row. The CLI measures 20 iterations after two warmups with allocation included and files excluded.

| Stage | Water median / p95 | Methane median / p95 |
| --- | ---: | ---: |
| Build elevation-only weights | 11.72 / 13.18 | 11.24 / 13.09 |
| Build full retention weights | 57.07 / 65.88 | 55.43 / 62.92 |
| Redistribute with cached elevation weights | 19.36 / 34.29 | 19.51 / 33.24 |
| Redistribute with cached full weights | 19.14 / 20.17 | 19.28 / 20.63 |
| Copy both placed fields for one 65² page | 0.015 / 0.035 | 0.008 / 0.019 |

The separate initial setup took 1.15 s for water and 1.13 s for methane, including the Planet Lab frames and projection to the chart. The CLI checks total and persistent mass with a relative tolerance of 10⁻⁶.

## Seasonal satellite check

**Keep the full rule experimental.** On Cube we compared unchanged regional supply, elevation alone and full redistribution against 12 dated scenes. Two regions were for development and four for evaluation. We used the same 45 kg/m² cover scale throughout. Lower mean absolute cover error is better. Each usable evaluation region has equal weight.

| Season in 2025 | Usable regions | Supply | Elevation | Full | Full shifted 5.76 km |
| --- | ---: | ---: | ---: | ---: | ---: |
| Winter | 2/4 | 38.69 pp | 41.11 pp | 43.02 pp | 37.14 pp |
| Spring | 4/4 | 32.46 pp | 32.44 pp | 32.69 pp | 33.31 pp |

The spring 95% interval for full minus supply was −0.07 to +0.78 percentage points. Against elevation it was −0.12 to +0.80. Neither supports an improvement. Winter fell short of the three-region minimum. The follow-up below uses new regions and a separate light-granite control.

[NOAA HRRR](https://registry.opendata.aws/noaa-hrrr-pds/) supplied snow mass and winds. This isolates redistribution from Planet Lab's climate generator. In one spring scene the analysis supplied zero across the chart while 10.88% of observed cover was classified as snow or ice. Redistribution alone cannot replace missing mass. The [Sentinel-2 scene classes](https://sentiwiki.copernicus.eu/web/s2-processing) are a proxy for visible cover. They include ice and can miss snow under trees. We excluded cloud, shadow, water and missing observations and required valid cover over at least 25% of a chart. Contains modified Copernicus Sentinel data 2025.

The terrain fork at `5b5fe9d` includes the per-scene coverage, paired region intervals and replay commands in `research/FIELD-CHECKS.md`. The runs reproduced byte for byte. All 60 point checks agreed with the source classes.

### 2026 follow-up

The same 45 kg/m² conversion and regional uncertainty test on six new regions again failed to establish an improvement. One spring scene had insufficient valid coverage. Errors are percentage points of visible cover.

| Season | Usable | Supply | Elevation | Full | Full minus supply, 95% | Full minus elevation, 95% |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Winter | 6/6 | 65.011 | 65.011 | 65.009 | −0.016 to +0.007 | −0.020 to +0.011 |
| Spring | 5/6 | 11.088 | 11.075 | 11.153 | 0 to +0.196 | 0 to +0.234 |

At Hocking the February HRRR input supplied zero snow across the window. Sentinel classified 69.57% of usable ground as snow or ice. Even perfect placement of the supplied mass cannot resolve that discrepancy. Four bright cells on the [Stone Mountain granite](https://pubs.usgs.gov/of/1998/0245/report.pdf#page=5) showed no false positives on either date. Both dates had zero snow supply, so this control provides little discrimination. The terrain fork at `2ede649` documents selection and limitations in `research/VALIDATION.md`. Contains modified Copernicus Sentinel data 2026.

Keep the simpler baseline for delivery. Revisit redistribution when independent measurements constrain the supply and conversion to visible cover.

## Methane controls

[The survey tests](test/snow-survey.test.js) vary one input at a time. In the precipitation proxy, a fully supplied column at 90 K delivers 8 kg/m²/day as solid. At 90.69 K the proxy splits delivery equally between phases. At 91.2 K all delivery is liquid. These points test the implementation's linear transition and fixed temperature scale. They provide no pressure-dependent phase boundary.

At a fixed supply on a symmetric hill, reversing the wind or the signed illumination reverses the favored slope. Increasing gravity from 1.35 to 9.81 m/s² reduces the lee enhancement under a 14 m/s wind. Halving the input mass halves the deposited field and zero supply leaves it empty. The test covers the regional phase proxy and the shared placement rule separately. It cannot calibrate methane mobility or establish where a real deposit occurs.
