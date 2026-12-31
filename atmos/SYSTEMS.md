# Atmos · Systems, atmospheric layers and condensate

See [Density fields and lighting](BODIES.md) for the revised isolated and frontal models, freely positioned Gaussian kernels, measured banding, the custom gas editor and cell exports. The block comparisons below remain available as baselines.

## Reproducible experiments

**One tower to synoptic organization.** The domain widths are choices for the experiment. A site is an opportunity for a rising column. Only columns reaching saturation produce a cloud. Changing the environment leaves candidate locations fixed within a layout. The initial positions and the individual strengths have separate deterministic random streams.

| Pattern | Window width | Potential sites | Spatial prescription |
| --- | ---: | ---: | --- |
| Isolated cell | 24 km | 1 | A rising core and upper outflow |
| Multicell cluster | 84 km | 26 | Nearby cores of different strength |
| Squall line | 360 km | 180 | Curved line with a trailing elevated shield |
| Convective complex | 600 km | 570 | Groups of cells sharing broad outflow |
| Tropical cyclone | 1,200 km | 1,450 | Eyewall and four spiral bands around a low |
| Frontal cyclone | 3,200 km | 2,950 | Comma head and two elongated frontal bands |
| Cold front | 108 km | 360 | An eastward band of uplift crosses fixed sites |

The scales and patterns draw on [NSSL storm types](https://www.nssl.noaa.gov/education/svrwx101/thunderstorms/types/), [NOAA tropical cyclone structure](https://noaa.gov/jetstream/tropical/tropical-cyclone-introduction/tropical-cyclone-structure) and [NOAA synoptic scales](https://noaa.gov/jetstream-synoptic-large-scale-meteorology). These layouts are hypotheses imposed on a local plane. A frontal layout does not solve frontogenesis. Rotation, planetary curvature, spherical circulation, moving fronts and storm trajectories are outside the model. The largest window is particularly sensitive to those omissions.

**Wind reversal.** Open the two ridge recipes. Both use seed 1729, 19 m/s wind and the same synthetic ridge. The eastward case has 16 cloudy sites with mean X of −2.70 km. Reversing the wind gives 15 with mean X of −0.49 km. The field includes random variation in lifting strength. A reversal need not mirror the entire group.

## Cold front passage

Open the [cold front example](https://splativerse.github.io/studies/atmos/dist/atmos.html#coldfront). Set **Evolution** to zero, press **Play** and follow the blue triangles. Turn on **Cell sites** to compare clear sites with those producing cloud. Pause, move the section, then open **Cell volume** to track one site as the front passes. The selected site stays fixed even when its cloud disappears.

With seed 1729, the preset holds the starting air at 24 °C, humidity at 76%, background forced lift at 0.15 km and the inversion at 7 km. It sets the sensible share of sunlight to zero to isolate mechanical lift. At 30 minutes, the following runs keep the same 360 opportunities for cloud.

| Cold air contrast | Launch humidity | Cloudy sites |
| ---: | ---: | ---: |
| 8 K | 76% | 93 |
| 8 K | 35% | 11 |
| 0 K | 76% | 0 |

These counts are model outputs. Strong heating, terrain or vertical wind can produce clouds even at zero contrast. The [UCAR description of weather fronts](https://scied.ucar.edu/learning-zone/how-weather-works/weather-fronts) motivates lifting warm air at the boundary. For this short local experiment, the [front model](src/front.js) borrows a speed scale from [density current research](https://journals.ametsoc.org/view/journals/atsc/82/8/JAS-D-24-0136.1.xml). The front moves east relative to the warm air at `sqrt(g H ΔT / T)`, with mixed layer depth H in metres and absolute temperature T in kelvin. The example gives about 19.9 m/s. A curved band centered slightly ahead of the boundary displaces air by a fraction of H, depending on speed and site strength. The parcel calculation then tests for saturation. Background winds still control drift and terrain lift. The contrast drives mechanical lift only. No cold air mass replaces the background sounding, and the study does not solve a synoptic front.

**Limit growth by ascent time** starts each site at its launch level. Every two minutes the model advances its parcel by a speed estimated from forced displacement over 600 seconds plus `0.14 sqrt(2 W)`, where W is positive parcel work in J/kg. The speed factor is illustrative. The current sounding caps the rise. Water supply and regional optical depth scale with the square of the fraction of potential depth reached. The detailed view samples the actual profile up to the growing top. The [NWS storm life cycle](https://www.weather.gov/spotterguide/life) provides context. Here the labels growing, mature, weakening and dissipated describe changes in modeled depth. They do not diagnose downdrafts or rainfall. A site can clear as soon as its lift falls short. The model does not transport an old cloud away from the source.

Recipes store `growth`, elapsed `minutes` and front `contrast` in K. Group ZIPs include `exchange.json` with site histories summarized by first onset (`onsetMin` when reached), current stage, ascent in metres and potential cloud depth in kilometres. The local mechanical contribution is `frontLiftKm`. Replaying from time zero gives the same result regardless of slider history.

## Independent seeds

The main seed controls the weather layout. Shape and size follow it unless you supply an unsigned 32-bit override, including zero. The atlas shares each draw across a sweep by default. **Shuffle tiles** draws a new main seed and enables **Vary by tile**. The seeded stream assigns values in panel order, left to right within each row, before testing for cloud. Changing weather at a fixed layout leaves each tile’s seed in place. The array recipe records `varySeeds` and a matching `tileSeeds[row][col]` matrix for independent draws. A null entry is an unused position in the unrolled array. Pinned shape and size values override the tile seed separately. **Use as base sample** makes the inspected seed the new shared seed.

Systems derive a separate pair for each fixed site, including clear sites. Changing the shape or size seed preserves the environmental profile, site positions, exchange and onset. Shape controls the turbulent field and the arrangement of plumes. Size multiplies the nominal width by a factor from 0.58 up to 1.52. Actual cloud dimensions also depend on ascent, shear and outflow. Read the effective lift width beside the site or in the inspector.

Browser recipes use `params.seededSize` and optional `shapeSeed` and `sizeSeed` in the same parameter object. Arrays store them in `base`. Original recipes without these fields retain their original widths and plume sequence. Group sites, selected cells and single-volume manifests include the resolved `form`. The regional and detailed representations share the seed pair and use different levels of geometric detail.

## Shadows and lower decks

The [shadow preview](src/receiver.js) projects extinction along the same solar direction as the volume lighting. A layer at height h above the receiver shifts east by `h / tan(elevation)`. Each voxel contributes its extinction times the slanted path length. The regional renderer projects Gaussian variance and integrated optical depth onto a smaller map. Direct transmission follows `exp(−τ)` with an illustrative ambient fill.

Surface-fed scenes use a flat plane at zero height, even over a ridge. Pressure-fed scenes use a textured, opaque cloud top 1.2 km below launch. This separation is a viewing choice. The deck has no independent microphysics or interaction with the upper cloud. Toggle it in Systems or in the inspector. Slices and internal lighting omit the receiver. Exported densities, fitted bodies, opacity errors and precipitation calculations exclude it.

## Where the updraft begins

Compare the [surface-fed cell](https://splativerse.github.io/studies/atmos/dist/atmos.html#isolated) with the [deep water deck](https://splativerse.github.io/studies/atmos/dist/atmos.html#jupiter). To isolate the source effect, open the first example, set **Sensible share** to zero and switch **Surface-fed** to **Pressure layer**. Keep the seed, lift, humidity and composition fixed. Both parcels first saturate at the same height. Look for the difference in the shape of the base. Then add heat and change **Source thickness** to see the condensation level move.

- **Surface-fed** uses local terrain and the mass of a 250 m layer at launch density. The source can be over land or liquid. A cloud first becomes visible where the lifted parcel reaches saturation, often well above the surface. See [Stull on the lifting condensation level](https://www.eoas.ubc.ca/books/Practical_Meteorology/mse3/Ch04-Moist.pdf#page=7).
- **Pressure layer** places zero height at the lower boundary of the sounding. Terrain and ridge lift drop out. The horizontal pressure gradient and central low still affect local pressure. Source thickness ranges from 1 to 10% of that pressure. At 6 bar and 2%, the pressure interval is 120 hPa. With g = 24.8 m/s² the layer contains 12,000 / 24.8 ≈ 484 kg/m². The local gradient converts that interval into an approximate geometric thickness. The hydrostatic pressure force balances gravity. Ascent depends on imposed lift, vertical motion and parcel buoyancy.
- Either source works with any supported mixture. Recipes can specify `params.source` as `surface` or `pressure` and `params.feedPercent` as a number. When omitted, the H₂/He preset uses a pressure layer, other presets use a surface, and the pressure interval defaults to 2%. Old hydrogen recipes will show updated warming and cloud shapes.

The isolated and zoomed system volumes measure pressure loss above saturation. A surface-fed core spreads over a relatively level base. The elevated example tapers into the rising gas, with a perimeter that starts condensing higher. Drier air erodes the edges of the modeled lobes. These shape rules and the choice of source depth are exploratory. The parcel calculation does not resolve turbulent entrainment. The array uses the same launch thermodynamics with its own simpler geometry.

The Jupiter example applies 24 km of forced lift from an 8 bar launch level. It illustrates a water cloud at several bars, inspired by [Galileo observations of a Jovian thunderstorm](https://science.nasa.gov/photojournal/water-cloud-thunderstorm-northwest-of-great-red-spot/). The lid is local to the modeled column. The experiment cannot predict whether Jupiter would initiate such a storm. Heavy condensable vapor can stabilize a hydrogen-rich atmosphere, as discussed by [Leconte et al.](https://arxiv.org/abs/1610.05506).

## Deep atmospheres

The [layer presets](src/decks.js) define local experiments in a hydrogen and helium carrier. **Vertical window** sets the column height above launch. Depth increases toward higher pressure, so a larger window explores farther *up* from the selected pressure. To start deeper, increase **Launch pressure**. One bar equals 1,000 hPa. When shortening the window, the controls also shorten any lift and inversion height that would lie beyond it. The stable lid initially sits at seven eighths of the selected height.

The pressure windows below are study assumptions. The last two columns show generated results at seed 1729 after 30 minutes in the isolated system with default exchange. The regional solver and the detailed volume integrate at different vertical resolutions, so the reported boundaries can differ slightly.

| Example | Condensate | Launch | Allowed pressure | Cloud base to top above launch | Cloud base to top pressure |
| --- | --- | ---: | ---: | ---: | ---: |
| [Jupiter](https://splativerse.github.io/studies/atmos/dist/atmos.html#jupiter) | Water | 8 bar | 2–12 bar | 1.5–30.7 km | 7.73–3.62 bar |
| [Saturn](https://splativerse.github.io/studies/atmos/dist/atmos.html#saturn) | Water | 18 bar | 4–30 bar | 5.3–85.5 km | 17.14–7.27 bar |
| [Uranus](https://splativerse.github.io/studies/atmos/dist/atmos.html#uranus) | Methane ice | 1.6 bar | 0.35–2.5 bar | 1.5–42.2 km | 1.53–0.35 bar |
| [Neptune](https://splativerse.github.io/studies/atmos/dist/atmos.html#neptune) | Methane ice | 1.7 bar | 0.12–2.5 bar | 0.7–39.1 km | 1.65–0.25 bar |
| [Super-Earth](https://splativerse.github.io/studies/atmos/dist/atmos.html#superearth) | Water | 25 bar | 0.5–60 bar | 4.6–44.0 km | 23.40–12.53 bar |

- The [outer planet probes white paper](https://www.lpi.usra.edu/decadal/opag/OutrPlan_Probes_Whiteppr19a.pdf#page=4) discusses composition-dependent Jovian water clouds and the deeper water ice and ammonia solution layers expected on Saturn. Here both use the existing water model with a 235.15 K cutoff. It omits ammonia, water ice formation aloft and ammonia–water solution chemistry.
- [Ice giant cloud simulations](https://iopscience.iop.org/article/10.3847/PSJ/ad0ed3) motivate a methane ice layer near a bar and possible higher clouds. The study uses a constant sublimation enthalpy of 9.7 kJ/mol and a triple-point anchor near 90.67 K and 11,690 Pa from [NIST methane phase data](https://webbook.nist.gov/cgi/cbook.cgi?ID=C74828&Mask=4). The frost calculation stops at 54 K. The particle density of 492 kg/m³ and spherical extinction are approximations. The legacy liquid methane path still describes Titan. Other ice giant decks such as hydrogen sulfide remain outside this experiment.
- The super-Earth is a hypothetical high-gravity world with a hydrogen envelope. Work on [water condensation in a temperate sub-Neptune](https://iopscience.iop.org/article/10.3847/2041-8213/ab59dc) motivates testing this combination. The chosen gravity, atmosphere and launch level are illustrative.

Hydrostatic pressure, saturation, the pressure window, available lift, stable lid and phase cutoff jointly constrain the cloud. The section darkens areas outside the pressure range at the cursor. A cloud can occupy a small fraction of the window, or the entire column can remain clear. The regional Gaussian overview can have faint tails beyond a modeled boundary. The grid contains one detailed layer at a time. The textured lower deck only receives shadows.

Retaining the original 24% of condensed mass over many tens of kilometres can make the column optically thick within a single voxel. The new water examples start at 0.3% retained and methane ice at 0.05%. These are adjustable rendering and supply assumptions. They affect extinction, the exchange budget and the input to the precipitation diagnostic. The study does not predict particle residence time. Droplet collection and fallout laws have no calibration for these deep atmospheres.

The vertical settings span 16, 32, 64, 128 and 256 km. The sounding always has 161 levels. The parcel step and voxel spacing increase with the domain to bound runtime. Narrow inversions can be missed. Ideal gas thermodynamics, constant heat capacities, uniform gravity, imposed lapse rates and the fixed species limits restrict the useful range. The model does not follow any world to its interior.

Saved parameters include `deck`, `windowKm` and `retainedPercent`. The ZIP manifest records the condensate and pressure bounds in `layer`. The profile uses SI units and the group sounding uses km and hPa. The existing density and Gaussian formats are unchanged.

## Geography, pressure and atmospheric layers

X points east, Y up and Z south. Angles increase clockwise from east. A ridge of variable height supplies ground elevation. The signed change in terrain elevation from the point 600 seconds upwind contributes to forced lift. The launch pressure and temperature follow the elevation of the local terrain. Wind shear tilts cores with height. Mean wind shifts upper outflow. Vertical wind independently adds its speed times 600 seconds, with total imposed lift bounded below by zero. This simplified [windward lift](https://cloudatlas.wmo.int/en/orographic-influences-on-the-windward-side.html) treatment omits flow blocking, lee waves and moisture depletion across a mountain.

Background datum pressure is p₀ + Gx/100 − D exp(−r²/(2R²)) in hPa, with x in km, gradient G in hPa per 100 km and a central deficit D. The central width depends on the layout. Hydrostatic integration uses dp/dz = −ρg, local vapor mixing ratio and 100 m steps. Isobars interpolate hydrostatic profiles spaced 10 hPa apart in datum pressure. Probe gradients use centered differences across 1 km horizontally and −ρg vertically. The horizontal magnitude is shown in hPa per 100 km. These fields supply the local launch state. Wind is independently prescribed. The low does not dynamically generate a cyclone.

The background temperature drops at 85% of the dry adiabatic rate through the mixed layer and follows the selected lapse rate above it. A 500 m inversion adds a temperature step. Humidity relaxes toward the upper value over 1.3 km. The tropopause caps the modeled rise and the temperature increases slowly above it. Height in the section is relative to the common datum. Each rising column starts a local mixed layer at the ground with an adjusted inversion and ceiling. The air probe marks below-ground samples. Contours follow the extrapolated background. See [NOAA atmospheric layers](https://prod-01-alb-www-noaa.woc.noaa.gov/jetstream/atmosphere/layers-of-atmosphere).

**Heat source.** For direct normal flux F, sun elevation θ, local reflectivity A and sensible share η, the stellar contribution is η (1−A) F sin θ. Add the other sensible flux and heat the source layer over 900 s. Its warming is total flux × 900 / (mass per area × specific heat). A 1,000 W/m² beam at 30° with 20% reflectivity and 40% sensible share supplies 160 W/m². Set the share to zero to relight without heating. New browser studies use η = 0.30 except the deep hydrogen case. Legacy inputs lacking this parameter use zero. The model assumes the specified direct beam reaches the launch level. It omits haze attenuation, cloud shadows on surface heating and longwave balance. [NASA's energy budget](https://science.nasa.gov/earth/earth-observatory/climate-and-earths-energy-budget/) motivates separating incoming, reflected and transferred energy.

## Interacting cells

With growth enabled, exchange and phase transfer use two-minute steps with rates scaled to the shorter interval.

Each candidate represents equal reference dry-air masses in a lower and an upper reservoir. The original profile supplies a forced parcel at each time step. The evolving variables are vapor and suspended condensate mixing ratios, plus lower and upper temperature anomalies. The same external heating is used as a launch condition at every step. It is outside the internal transfer budget.

1. In the default ten-minute exchange model the parcel column supplies a potential condensed mass per area. A fraction, limited to 3.5% of the remaining vapor per ten minutes, transfers from vapor to liquid. The corresponding latent heat warms the upper reservoir.
2. Some retained liquid evaporates into unsaturated air. The return is limited by available condensate, humidity deficit and the liquid temperature cutoff. Evaporation cools the lower reservoir. This uses the fluid's latent heat. No mass leaves the group as rainfall.
3. Neighboring sites exchange vapor, condensate and thermal anomalies along symmetric distance-weighted edges with a reach of 12–46 km. Normalization limits the total outgoing fraction. A cold neighbor adds a heuristic lift increment on the warm side. The altered humidity, temperatures and lift enter the next parcel calculation. Turning off exchange disables these links and leaves local phase changes running.

The graph conserves the sum of vapor plus liquid and the sum of cp(ΔTlower + ΔTupper) + Lv qv for the equal reference masses. These are diagnostics of the exchange calculation. They do not establish closure of the atmosphere's total energy budget. The renderable Gaussian masses are optical proxies built from each updated parcel. They do not equal the graph's prognostic reservoirs. Coefficients and interaction distances are experimental. See [NASA on latent heating](https://science.nasa.gov/earth/earth-observatory/climate-and-earths-energy-budget/) and [NSSL on multicell storms](https://www.nssl.noaa.gov/education/svrwx101/thunderstorms/types/).

## Planetary gases and cloud material

- **Air with variable CO₂ and liquid water.** The dry mixture determines molecular mass, gas constant and heat capacity. Increasing CO₂ here has no greenhouse radiative transfer calculation.
- **Nitrogen with optional argon and liquid methane.** On [Titan](https://science.nasa.gov/saturn/moons/titan/facts/), water ice plays the role of rock. [Webb observations](https://science.nasa.gov/missions/webb/webbs-titan-forecast-partly-cloudy-with-occasional-methane-showers/) support methane convection. [Titan storm calculations](https://www.nature.com/articles/nature04933) motivate testing humidity aloft. The high-humidity starting point is an experiment. The 90.67 K liquid boundary omits methane ice and mixed methane–ethane–nitrogen phases. Consequently this study misses deep cold cloud tops.
- **Hydrogen and helium with deep water clouds.** The starting 6 bar, 290 K experiment is a local deck inspired by [Jupiter's layered atmosphere](https://www.nasa.gov/centers-and-facilities/goddard/how-a-nasa-scientist-looks-in-the-depths-of-the-great-red-spot-to-find-water-on-jupiter/). Heavy water vapor in a light carrier changes virtual temperature. The simple parcel model omits composition gradients, ammonia chemistry and mixed-phase inhibition. The pressure layer ignores terrain. The deep layer has no assumed rocky surface.

These families bind gas mixtures, condensates, units and valid temperature windows. Additional materials need their own saturation law, latent heat, phase limits, droplet density and optical and microphysical constraints. [Yang, Cowan and Abbot](https://arxiv.org/abs/1307.0515) illustrate why a global model would need feedback between incident radiation, cloud albedo and convection.

## Exported groups

The multi-site overview projects a sparse mixture of Gaussian cores and outflow directly. No system-wide voxel grid is built. Overhead integrates vertically. Oblique views project the rotated covariance. The brightness is a relief and optical-depth preview. The horizontal and vertical cuts evaluate local extinction scaled to a 1 km reference path. Large groups use fewer core Gaussians per site. Analytic Gaussian tails can extend beyond nominal boundaries. The packet preserves the unclipped parameters.

- **recipe.json** replays the group. Camera and cursor settings are recorded separately in the manifest.
- **cell.json** and **extinction.f32** contain the selected local field when viewing a cell. A fitted cell adds **approximation.f32**. The isolated system has no overview rows.
- **gaussians.f32**, when present, has the same ten-field SI layout as the single-cloud packet. The direct group primitives use diagonal covariances. Tilt emerges from displaced centers. Each mass equals the central vertical optical depth times 2πσxσz.
- **cells.json** contains km coordinates, site indices and row ranges. **exchange.json** lists every site, including inactive ones, and the before and after budgets. **sounding.json** gives the pressure, temperature, relative humidity fraction, density and vertical pressure gradient at the probe.
- **manifest.json** records the window, view, split, row layout and units. Group data and individual voxel fits are separate representations. The group preview has no trained network or Ray integration.

## Adaptive fitting and warm rain

Alongside the default free centers, the single-cloud inspector offers fixed blocks and a best-first binary partition. The adaptive budget is ceil(0.28 × occupied 4³ blocks). It splits along the largest extinction-weighted variance at the weighted center, prioritizing large partially occupied regions while discounting opaque interiors and tiny wisps. Each leaf preserves its mass and full second moments including cell thickness. A recipe block value of zero denotes adaptive fitting. In the ZIP, **blocks.u16** gives minimum voxel indices and **sizes.u16** gives the corresponding XYZ extents. The original corpus script retains fixed 4³ training patches.

The diagnostic inverts extinction to liquid concentration using the droplet radius and fluid density. For unmodified Earth air with liquid water at 273.15 K or warmer, a [Kessler-type threshold](https://www.atmos.albany.edu/facstaff/rfovell/ATM562/ATM562_notes.pdf) converts the fraction 1−exp(−900/1000) of liquid above 1 g per kg dry air over 15 minutes. This original number describes potential in-cloud conversion. A [separate fallout experiment](FALLOUT.md) estimates delivery to the lower boundary. Methane and altered gases return a missing value. [Loftus and Wordsworth](https://arxiv.org/abs/2102.09570) discuss how gravity, drag and evaporation constrain drop survival on different worlds.

Run `npm run study` for the original profiles, six camera angles and seed 1729. The cloud onset case uses 536 adaptive primitives versus 1,911 occupied 4³ blocks. The mean opacity error is 2.55 percentage points versus 1.25 points. Direct transmission error is 0.70 points versus 0.52. Warm rain conversion is 1.20% of original liquid mass and 2.57% after the adaptive fit. Conserving mass still permits excessive local peaks. Use the original field for this diagnostic and track the discrepancy when optimizing compression. These numbers are development comparisons on synthetic inputs, with no performance or observational validation.
