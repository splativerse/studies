# Where communities meet

A climate class has a boundary. A forest edge can span a hillside. Botanist asks what happens if the mean climate crosses that boundary while nearby patches stay warmer, wetter, colder or drier.

## Climate and overlap

The classifier follows the [Köppen–Geiger criteria described by Sparey, Cox and Williamson](https://bg.copernicus.org/articles/20/451/2023/index.html). We use a northern calendar with April through September as summer, check dry climates first and use 0 °C for the temperate–continental divide. A warmest month of 10 °C or less enters the polar group after the dry test. The tropical seasonal climates share Aw. These conventions give 30 classes.

Each [reference climate](src/climate.js) has a cosine temperature cycle and a monthly allocation of annual precipitation. The study interpolates each month between the chosen climates. At 51 positions it classifies 512 perturbed profiles to draw the bands. The selected position gets its own calculation. Intermediate classes can appear even if neither endpoint belongs to them.

At maximum variation, independent normal draws shift annual temperature by a standard deviation of 4 °C and seasonal half-range by 2 °C. A lognormal rainfall multiplier has a log standard deviation of 0.55 before normalization. The slider scales these three deviations. Opposite pairs of temperature shifts and a mean-one rainfall multiplier preserve the mean of every month. A fixed seed keeps the same anomalies as the mean moves. This is a distribution of local climates, with no spatial correlation or year-to-year weather.

## Environmental values

The [site table](src/model.js) supplies one plausible set of assumptions per code. Real sites in the same class can have very different soils, elevations and radiation budgets. Only temperature and precipitation determine the code. Use local data in place of these defaults where available.

| Fields | Interpretation |
| --- | --- |
| `monthlyTemperatureC`, `monthlyPrecipitationMm` | Twelve monthly means in °C and totals in mm, January first. Annual temperature weights months equally. Annual precipitation sums them. |
| `annualTemperatureC`, `annualTemperatureK`, `coldestMonthC`, `warmestMonthC` | Mean and extremes of the monthly means. |
| `growingMonths`, `growingTemperatureC` | Count and mean of months above 5 °C. With none, the mean is null. Plantae uses the warmest month as a fallback and clips its input to −5 through 40 °C. |
| `latitudeDegN`, `elevationM`, `pressureKPa` | Latitude and elevation interpolate between reference sites. Pressure follows the [NASA troposphere fit](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/earth-atmosphere-equation-metric/) at that elevation. |
| `surfaceSolarWm2`, `stellarFluxWm2` | Interpolated daily mean shortwave at the ground and a fixed 1361 W/m² at normal incidence above the atmosphere. See [Earth’s energy budget](https://science.nasa.gov/earth/earth-observatory/climate-and-earths-energy-budget/). |
| `thermalEmissionWm2` | Average of 0.97 σ T⁴ over the twelve months, substituting air temperature in kelvin for surface temperature. This estimates upward emission only. [Stefan–Boltzmann constant](https://physics.nist.gov/cgi-bin/cuu/Value?sigma) |
| `daylightPPFD` | Approximate daylight photon flux in µmol/m²/s. A 12-hour day and about 2 µmol per joule of incident sunlight give four times the daily mean flux. The shade forms receive 32% of that value. |
| `soil`, `wetness`, `soilWaterFraction` | The classified site supplies substrate. Endpoint wetness interpolates, adjusted locally by 14 times the natural log of the rainfall ratio minus 0.45 per °C of warming. For land, clamp to 1–74 on the Plantae scale. Divide by 75 and multiply by an assumed water capacity of 0.22 for sand, 0.39 for loam, 0.47 for clay or 0.16 for rocky soil. Ice has no soil water value. |
| `gravityG` | Surface gravity in Earth units. Reference sites use 1 g. Survey gravity passes into every plant. The reference pressure profile and climate are held fixed for a controlled comparison. See [height assumptions](../plantae/STUDY.md#how-tall-is-a-mature-plant). |
| `co2Ppm`, `oxygenPercent` | Fixed Earth-like dry air with 420 ppm CO₂ and 21% oxygen by volume. |

The moisture estimate is a scenario input in m³/m³. It omits drainage, rooting depth, snow storage, groundwater and evapotranspiration. The radiation estimates omit local slope and explicit cloud and canopy transfer.

## Growth forms

The lists draw on NASA Mission Biomes descriptions of [rainforest](https://science.nasa.gov/kids/earth/mission-biomes/biorainforest/), [grassland](https://science.nasa.gov/kids/earth/mission-biomes/biograssland/), [desert](https://science.nasa.gov/kids/earth/mission-biomes/biodesert/), [shrubland](https://science.nasa.gov/kids/earth/mission-biomes/bioshrubland/), [coniferous forest](https://science.nasa.gov/kids/earth/mission-biomes/bioconiferous/) and [tundra](https://science.nasa.gov/kids/earth/mission-biomes/biotundra/).

The first of four forms gets four chances in ten, the next three, then two and one. Each class contributes its share of local climates times these rank weights. Shared forms accumulate contributions across classes. The survey draws 32 sites with replacement and one plant per vegetated site. Ice contributes bare area. Exposed rock within an ice cap can contribute lichens. The gallery also includes rare forms missed by the sample.

The weights are editorial choices. The forms represent architectures that could occur under these conditions. Predicting a native species list or actual vegetation cover would require regional history, dispersal, disturbance and land use. The [Plantae field notes](../plantae/STUDY.md) explain how each recipe becomes geometry.

## Communities within a climate

**Plant community** changes the growth-form pool for each sampled site while keeping its weather fixed. Woodland favors trees already in the regional pool. Shrubland and grassland favor low cover. Wet meadow assumes a local water supply and a minimum wetness index of 63. Ice and tundra retain their reference pools. Desert climates retain the reference pool for woodland and grassland. The selected community is a scenario assumption. Fire, grazers, soils, seasonality and land use could all change the outcome.

The [Prairie transect](https://splativerse.github.io/studies/botanist/dist/botanist.html#prairie) interpolates from BSk to Cfb as a dry-to-wet experiment. For temperate grasslands, annual precipitation below 375 mm selects shortgrass, 375 to below 625 mm selects mixed-grass, and 625 mm and above selects tallgrass. These are illustrative bins informed by [USDA grassland research](https://research.fs.usda.gov/download/treesearch/41020.pdf#page=183). Neighboring sites can land in different bins, including within one climate code. See the National Park Service accounts of [mixed-grass prairie](https://www.nps.gov/articles/000/prairie-ecology-badl.htm) and [tallgrass ecosystems](https://www.nps.gov/tapr/learn/nature/a-complex-prairie-ecosystem.htm). Species names identify architectural analogues. Applying them beyond North America is speculative.

In a [shortgrass plot](https://splativerse.github.io/studies/botanist/dist/botanist.html#shortgrass), the default ground is prairie gravel. Explicit geological choices override it. The 32 plot draws still describe community composition. Up to 25 placed individuals supply the starting geometry. Nearby grass clumps fill suitable ground using the [same placement rule as Plantae](../plantae/src/prairie.js). Extra clumps avoid occupied bases, stone, gravel and ice. These instances appear in `layout.grass`, where `source` indexes `layout.roots`, positions are in metres and `turn` is in radians. The density slider changes the visual stand while keeping the survey weights and original individuals fixed.

The survey JSON reports climate weights, community shares in `habitats`, substrate shares in `soils`, and individual site recipes. [Ground materials](../materials/) draw on this distribution.

## Where can a plant establish?

Climate defines a pool of candidates. A separate site model proposes ground cover. In **Site estimate**, a wet meadow favors stream gravel, cold exposed rock favors scree and dry areas favor desert pavement. Forests and grasslands get different amounts of loose gravel. Climate alone cannot identify bedrock. Choose a setting explicitly to try a lava flow in any climate.

### How much space can neighbors share?

Open **Space claims** in a [woodland](https://splativerse.github.io/studies/botanist/dist/botanist.html#woodland). Set **Stand density** to zero to see the original plants, then raise it to add neighbors in a repeatable order. The [placement model](src/space.js) uses the crown of each generated plant at its selected age, gravity and local climate. Plant spacing is measured in metres.

- A solid center marks the base. Each new plant must clear every base and stone, including those of earlier neighbors.
- A ring marks the spacing radius. When the shorter plant reaches at least 45% of its neighbor’s height, both plants need room for their rings. Grass can interleave its blades. Woody plants claim a larger fraction of their crowns. Low water availability increases spacing and reduces establishment attempts.
- Below that height ratio, ferns and other shade-tolerant forms can grow beneath a taller neighbor. Sun-demanding plants keep their bases outside the inner 52% of its crown radius. The map draws dashed shade boundaries where the stand has a shorter layer, omitting circles under three display units in radius. Colors group plants by height up to 0.6 m, above 0.6 through 3 m, and above 3 m.

The sampler tries nearby sites and scattered ones across the plot. Only forms already established in the plot can supply new neighbors. Bark colonies and twining vines need a host, so the sampler skips additional copies. The preview shares geometry within each group and rotates each copy. Up to 600 added plants can appear outside the prairie, with a lower limit for complex forms to keep the preview responsive. At 100% the model takes two thirds of that stand’s accepted sequence. At 150% it uses the whole sequence. The prairie uses its own **Grass density** candidate stream with the same spacing checks.

In the saved layout, `roots` gives the original plants. Each entry stores its survey `plot`, protected radius `r`, spacing radius `claim`, crown `radius`, `height`, and shade tolerance `shade`. Each extra in `recruits` or `grass` references a zero-based `source` in `roots` and supplies its own coordinates and rotation in radians. The thresholds and geometry budget are illustrative. Plant counts describe the rendered stand. They do not estimate population density, growth over time, root systems or light transport.

### Lichens on permanent ice

The [nunatak example](https://splativerse.github.io/studies/botanist/dist/botanist.html#nunatak) shows a metre-scale patch of a rocky ridge emerging through ice. [Antarctic surveys](https://www.nature.com/articles/s41561-024-01492-4) record lichens on isolated outcrops. Some [Antarctic lichens](https://www.antarctica.gov.au/about-antarctica/plants/lichens/) can take up water vapour from snow and ice. The model keeps EF air temperatures and gives exposed rock a low, illustrative wetness of 8 with no soil reservoir. It does not predict growth rates or simulate snow cover.

Under **Site estimate** or **Frost scree**, the rock slider exposes 0–20% of local EF samples in a fixed seeded order. This is a local scenario assumption, unrelated to continent-wide ice cover. Only the exposed samples admit a potential rock lichen. The other EF plots stay empty. **Soil only** restores uninterrupted ice. The climate table keeps the EF reference free of rooted plants and lists the rock-dependent exception separately.

The ground mix reserves the exposed fraction for granite. Each EF lichen gets up to 256 attempts to find an exposed patch. Its host and colony share the same fractured surface. The layout stores the host as an entry in `roots` with `attachment` set to `Rock outcrop` and a vertical offset `y` in metres. The weight describes available habitat. Actual lichen cover may be much smaller. A rare form can appear in the gallery and miss all 32 plots.

### Ground placement

**Rock cover** is a relative intensity. The readout shows the actual share assigned to Lithos materials, including loose sand and fines. Ice keeps its area. The remaining area carries soil, humus and thatch in proportion to the local survey. Large rocks occupy a separate layer. A black sand shore can have a high mineral fraction and few large stones.

On a nunatak, the planner reserves the scarce host sites before placing loose stones. Elsewhere it reserves the footprints of coarse stones before testing up to 48 candidate positions per plant. The strongest [world-space sample](../materials/tiling.js) determines the local patch. Roots avoid solid crust, shingle and ice. Ferns and sedges favor humus or clay. Rock lichens favor mineral patches and use their own support geometry. Failed placements leave gaps. On [weathered lava](https://www.nps.gov/articles/000/crmo-ecosystems.htm), actual establishment also depends on soil accumulation, drainage and time since eruption. The rules approximate those opportunities without simulating succession.

The black sand grove takes inspiration from [Punaluʻu](https://www.gohawaii.com/islands/hawaii-big-island/regions/kau/punaluu-black-sand-beach) and [rapid fragmentation of lava in seawater](https://www.nps.gov/articles/coastal-sediments-sand-colors.htm). The scenario uses a tropical climate, sandy substrate and an assumed fresh-water supply behind the beach. It reserves open sand toward positive Z. The geometry, species mix and elevation are illustrative. There is no shoreline, salt spray or tide simulation. Outside the tropical A climates, Palm grove falls back to local reference vegetation.

In a saved survey, the first mixed material contains a layout with the plot width and coordinates in metres, the tile seed, zero-based indices into the 32 plots, and individual Lithos recipes. The preview uses the same ground mask as the maps before wavelet deformation. Extreme warps, blended patch edges and altered texture weights can change which substrate appears under a plant. Save the material ZIP for an edited layout. The survey records the initial mix at the chosen geological setting.
