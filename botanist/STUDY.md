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

The first of four forms gets four chances in ten, the next three, then two and one. Each class contributes its share of local climates times these rank weights. Shared forms accumulate contributions across classes. The survey draws 32 sites with replacement and one plant per vegetated site. Permanent ice contributes only bare area. The gallery also includes rare forms missed by the sample.

The weights are editorial choices. The forms represent architectures that could occur under these conditions. Predicting a native species list or actual vegetation cover would require regional history, dispersal, disturbance and land use. The [Plantae field notes](../plantae/STUDY.md) explain how each recipe becomes geometry.

## Communities within a climate

**Plant community** changes the growth-form pool for each sampled site while keeping its weather fixed. Woodland favors trees already in the regional pool. Shrubland and grassland favor low cover. Wet meadow assumes a local water supply and a minimum wetness index of 63. Ice and tundra retain their reference pools. Desert climates retain the reference pool for woodland and grassland. The selected community is a scenario assumption. Fire, grazers, soils, seasonality and land use could all change the outcome.

The [Prairie transect](https://splativerse.github.io/studies/botanist/dist/botanist.html#prairie) interpolates from BSk to Cfb as a dry-to-wet experiment. For temperate grasslands, annual precipitation below 375 mm selects shortgrass, 375 to below 625 mm selects mixed-grass, and 625 mm and above selects tallgrass. These are illustrative bins informed by [USDA grassland research](https://research.fs.usda.gov/download/treesearch/41020.pdf#page=183). Neighboring sites can land in different bins, including within one climate code. See the National Park Service accounts of [mixed-grass prairie](https://www.nps.gov/articles/000/prairie-ecology-badl.htm) and [tallgrass ecosystems](https://www.nps.gov/tapr/learn/nature/a-complex-prairie-ecosystem.htm). Species names identify architectural analogues. Applying them beyond North America is speculative.

The survey JSON reports climate weights, community shares in `habitats`, substrate shares in `soils`, and individual site recipes. [Ground materials](../materials/) draw on this distribution.
