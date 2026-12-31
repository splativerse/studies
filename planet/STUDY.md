# From a planet to a cloud

[Run Planet Lab](https://splativerse.github.io/studies/planet/dist/planet.html) · [Reproduce the comparison](README.md) · [Measurements](examples/measure.json)

## Starting conditions

Keep three decisions separate. A provider describes the planet, a seeded circulation determines the weather, and a local parcel determines whether a cloud can grow. Persist the resolved controls with the seed. A new release can then change the distribution of new planets without redrawing an old one.

| Input | What Planet Lab uses today | What a planet provider could add |
| --- | --- | --- |
| Solid body and reservoirs | Orbis or [plates and erosion](TILES.md#plates-and-erosion) determines relief and shorelines. Hydros supplies temperature, evaporated mass and exposed ice. | Supply independent sampled maps of terrain, liquid inventory and surface phase, including seasonal ice. |
| Gas and gravity | Air with water, nitrogen with methane, four hydrogen decks, or no atmosphere. Each profile supplies launch pressure, gravity and parcel physics. | Choose the pressure level, species, abundance, gravity and validated phase range for each deck. Keep unknown composition explicit. |
| Star and orbit | Prescribed thermal conditions can include seasonal departures from tilt, year length and relative stellar heating. The light on the globe is fixed for comparison. | Supply incident flux and direction over time from the star and orbit. Keep orbital inclination separate from spin-axis tilt. Include eccentricity, season, rotation or synchronous illumination, albedo, internal heat and thermal lag. |
| Rotation and radius | Enter rotation period, radius and jet settings. Radius converts radii per tick to m/s. | Use the provider's rotation and wind estimate to bound jet spacing. Feed an available spacing in metres through [bandScale](src/model.js) at the stated reference latitude. |
| Magnetosphere | No direct effect on terrestrial cloud formation in this model. | Keep magnetic axis, stellar wind and activity separate for upper-atmosphere experiments such as aurorae and escape. |
| Weather | Seeded fronts, circulation, vortex tracks and fixed parcel identities. | Provide a stable per-body weather seed, local position and clock. A time jump can rebuild weather independently of Ray's lighting. |

Use physical constraints first. A dry atmosphere and an airless body have no clouds. A drained basin can still have clouds if the air arriving there contains vapour. A planet without exposed ground uses a pressure deck. The four deep presets are specific Atmos experiments. A giant's bulk radius alone gives no launch pressure or cloud altitude.

### Coverage across studies

Splativerse's Bodies `system/kinds.txt` uses queries on physical values, with 13 example names in `system/kinds.md`. Use those queries as a coverage check. Keep the independent [Orbis classifications](../orbis/STUDY.md#classification), including their temperature, exposure, composition and mass axes. This table describes experiments and gaps. The presets do not assert that a system generator would produce the same world.

| Bodies queries | Working comparison or gap |
| --- | --- |
| rock, desert | Bare rock removes the air. Dry plateau keeps wind but supplies no liquid. |
| lakes, continents, ocean | Water lakes, Mixed coast, Rain shadow and Open ocean span small basins to complete coverage. Methane lakes adds a different condensable beyond the water query. |
| frozen, ice | Pack ice tests exposed ice. Orbis also represents buried reservoirs. Bulk ice and surface cover are separate quantities. |
| giant, ice-giant | Narrow jets and Wide belts use deep water decks. Retrograde and Fast jets use methane ice decks. |
| hull | A hydrogen deck is a partial analogue. The transition to exposed ground is unresolved. |
| iron, lava | Orbis can vary metal content. Hydros can animate basalt. A coupled metal or silicate vapour column is missing. |
| hot-giant | Missing high-temperature cloud chemistry and longitudinal stellar forcing. Keep it distinct from the deep water decks. |

## Ventus circulation

[Atmos flow](../atmos/FLOW.md) supplies the seeded analytic field and the primed, damped advection solver. Both operate on Cartesian tangent velocities. A three-hour tick has a bounded history. Seeking never requires elapsed-time replay. Time interpolation blends adjacent fields before evaluating the local parcel. Surface runs share a single lower wind array. Giant pairs compare the two solvers at identical forcing. The 512 fixed sites provide equal-area samples for counting and inspection.

The [forcing](../atmos/src/flow.js) uses a signed zonal component, rotating lows with inflow and highs with outflow, and a control on cross-equatorial wind. The original forcing option preserves the earlier Atmos experiment. In the alternating mode a seeded wave perturbs the interface between opposing jets. The single mode has one reversed latitude band. Horizontal shear along these boundaries perturbs moisture and northward flow. Vertical shear controls the tilt of a local cloud. A polar vortex can carry a polygonal north jet or a ring of smaller pressure systems. Zero lobes gives a circular jet. Three to eight give polygons. These are prescribed features maintained by forcing.

The inspirations are [Jupiter's opposing jets](https://science.nasa.gov/photojournal/jets-at-jupiter/), [Juno's polar cyclones](https://science.nasa.gov/jupiter/jupiter-facts/) and [Saturn's north polar jet](https://science.nasa.gov/saturn/facts/). The [seeded variation](src/model.js) gives a single reverse band a 5% probability on giants. This is an artistic choice. The signed wind, vortex count, sense, spin, drift, equatorial exchange and polar structure remain editable.

**Wind projection** mixes the [spectrally projected wind](../atmos/FLOW.md#how-the-experiment-works) into each fluid step. Partial projection leaves convergence to drive lift. The projected wind also drives the local sea and the sampled swell history. Analytic forcing, daily current inputs and the prescribed storm pressure map stay independent of this step.

**Fine eddies** traces moisture detail upstream through the snapshot before cloud selection. It affects both wind models, the upper veil, precipitation, tile queries and cloud recipes. On giant worlds it fades in from about 37° to 64° latitude in either hemisphere. Lower latitudes retain the long streaks of the existing belt model. The ice giants retain their low optical contrast. Only the coarse wind appears in the nine-channel wind grid. The manifest stores both controls and evaluated parcel recipes. A consumer that needs new samples between sites must evaluate the tracer or use a sampled weather product.

| Lab atmosphere | Projection per step | Fine eddies |
| --- | ---: | ---: |
| Temperate water | 7% | 42% |
| Methane lakes | 5% | 32% |
| Narrow jets | 20% | 94% |
| Wide belts | 14% | 55% |
| Retrograde | 8% | 30% |
| Fast jets | 16% | 65% |

These are artistic starting points. Rain shadow starts with zero projection to preserve its windward cloud threshold. Airless and very dry presets start with both off. Seeded variation draws each setting from 65–135% of the family value, capped at 100%, using a separate stream. Saved planets lacking the two keys and the original `preset()` fixtures retain zero. The catalogue uses `labPreset()`.

On the local CPU, rendering two 210 px Narrow jets globes looking north took 106 ms with both controls off and 173 ms with the lab settings. The corresponding field pairs took 75 and 111 ms. These are indicative Node medians over ticks 65–69 after one warmup. The [controlled comparison](scripts/spectral/README.md) uses a longer trace and measures full projection separately.

## Wind belts and persistent storms

**Trades and westerlies** uses the near-surface pattern in [NOAA's circulation overview](https://www.noaa.gov/jetstream/global/global-atmospheric-circulations). For a positive zonal wind setting the tropical trades and polar easterlies travel west, and midlatitude westerlies travel east. The tropical edge starts at 30° times the square root of (day hours / 24) × (6,371 km / radius), limited to 16–55°. The polar edge is halfway from there to the pole. **Counterflow** multiplies the westward portion. Eddies and meanders can still reverse the local wind. This is an Earth-calibrated approximation. A planet's rotation and size alone cannot establish its heating gradients, cell boundaries or high-altitude jets.

**Latitude rings** shares one spherical grid. A seeded, monotone latitude mapping varies the widths. Each ring receives a signed rate, usually reversing the previous one. **Ring exchange** widens the transition, permits more cross-flow and adds bounded north–south diffusion in the fluid run. Zero still allows some numerical mixing. [Cloud detail](src/belts.js) samples each neighboring ring at its own absolute phase before blending. This keeps the interface from winding into arbitrarily fine stripes after a seek.

For giant decks the displayed mixing angle uses a [Rhines scaling](https://iopscience.iop.org/article/10.1088/0004-637X/756/2/132) proportional to √(U / (2 Ω R)), limited to 0.035–0.25 radians. U is a fraction of the column thermal speed modulated by jet strength. Rotation, radius and local zonal velocity stretch moisture detail along the belts before condensation. The coefficients and palette are artistic. At tick 64 with seed 1729 the ratio of along-jet to cross-jet cloud cover differences fell from 0.90 at 18,000 km to 0.35 at 70,000 km. The [test](test/planet.test.js) compares equal angular offsets across 41 latitude rows.

**Persistent storms** uses a separate stream from the weather seed. Giant presets start at a 35% chance of one oval, with a 25% conditional chance of a second in the opposite hemisphere. These frequencies are adjustable scenario choices. Once drawn, the system has a prescribed drifting track. Positive **Oval spin** drives an anticyclone and negative spin drives a cyclone. Zero removes the rotational contribution while retaining the pressure feature. The angular rate sets tangential forcing in an elliptical frame. Its influence tapers to zero at two nominal radii. Advection can carry the wake farther. In [the P1 test](test/storms.test.js), 1.25 minor radii south of the centre, eastward wind in B changed from −4.7 m/s at rest to +54.9 m/s at +5°/h and −60.9 m/s at −5°/h. The jets respond to the vortex. They do not determine its lifetime or track.

**Chemistry seed**, **Cloud tint** and **Band contrast** describe illustrative visible colors. They leave the cloud classification and extinction grids intact. In Fast jets, site 152, tick 64, 420 of 4,096 vertical samples in the 48 km flight tile had middle optical depth below 0.1 and upper depth above 0.1. Both 64³ volumes matched exactly at 0%, 9% and 100% contrast. These are local openings in one tile. Connectivity across sites remains untested.

## Pressure and storm handoff

[Pressure](src/storms.js) adds smooth positive and negative anomalies at the forcing centres. The local hurricane experiment adds a [Holland radial pressure and wind profile](https://journals.ametsoc.org/view/journals/mwre/108/8/1520-0493_1980_108_1212_aamotw_2_0_co_2.xml) with B = 1.5, reference gas density, latitude and rotation period. The pressure drop is a fraction of launch pressure, scaled by exposed condensable supply on solid worlds. A giant can draw from its deck. Vacuum, zero lift, zero humidity and dry or predominantly frozen sources prevent intensification. The [example](examples/hurricane.json) has a 38.2 km eye, within [NOAA's typical range](https://www.aoml.noaa.gov/hrd/tcfaq/A11.html?print=yes), and 58.7 m/s at a 35 km wind radius. This is a synthetic gradient wind. Automatic arm count is an artistic response to angular speed. [Rainband dynamics](https://journals.ametsoc.org/view/journals/atsc/60/10/1520-0469_2003_60_1239_sbiash_2.0.co_2.xml) are more complex.

With the pressure view or a forced low, each atmospheric side of **Field ZIP** adds an optional `pressure` grid and `pressureModel` with baseline hPa and event records. The first channel is anomaly in hPa. The next three form a Cartesian tangent gradient in hPa per 100 km. The display scales colors by reference pressure and radius. Use the grid values for comparisons. Scope IDs such as `ventus1/1729/V2` by provider body. V slots are regional systems, N and S are polar companions, P slots are persistent ovals. Keep the seed, resolved parameters, absolute tick and model version.

At Earth radius one equatorial grid interval spans about 313 km. Use `field.stormMap.at(...xyz)` for continuous pressure and `planet.parcelAt(id, xyz)` for the local wind, lift, moisture and cloud response. The narrow hurricane profile leaves the global wind grid, swell history and parcel launch pressure at their background values. Persistent giant ovals modify the actual wind grid. The pressure map is diagnostic. The JavaScript provider still evaluates these features before the Vulkan upper-layer pass.

## Coupling and limits

1. [Orbis and Hydros adapters](src/inputs.js) supply independent grids and reference reservoirs. The mixed mask uses warm liquid below absolute sine latitude 0.48, cold liquid to 0.84 and a freezing experiment beyond it. Hydros computes evaporated mass over its own trial. Normalize positive mass by the reference vapour capacity and reduce availability under floating ice. The solid in the methane trial sinks, leaving exposed liquid.
2. [Ventus](src/ventus.js) estimates a slower current from two adjacent daily analytic wind samples lagged by one day. A one-day backtrace moves at most one meridional grid interval. Test the wet mask and exposed ice at eight points, stopping at the first blocked sample. Blend 70% of the transported properties with the local reservoir. The shoreline stays fixed. This diagnostic omits tides, continuous ocean history and a conserved ocean heat budget.
3. Sample upwind moisture along 16 three-hour steps through the current wind snapshot. This gives incoming air a 48-hour footprint over land. A signed terrain difference increases ascent on the windward side and reduces lift and humidity downwind. Warm terrain helps moist air rise. The surface changes formation without redirecting the shared planetary jets.
4. In two-layer mode the lower parcel estimate feeds an upper tracer. Four samples along an upper backtrace give a downwind veil. One layer disables this work. The upper layer has a separate eastward velocity offset. There is no independent upper thermodynamic sounding or feedback to the lower solver. The second layer represents outflow from lower clouds. Detached decks and vertically reversing winds would require more levels.
5. [Atmos](../atmos/src/parcel.js) evaluates saturation, buoyancy, depth and condensate. The [volume generator](../atmos/src/volume.js) interpolates profile condensate vertically. It applies the lower shear and smoothly blends in differential upper displacement above the lower quarter of the cloud. Transfer and incoming veil broaden the crown. Dividing extinction by the dilation squared counteracts the extra area. A rising cloud can change depth between ticks. No persistent droplet identities or precipitation budget are implied.

The globe uses a cheap cover proxy and illustrative surface colors. The side projections use actual extinction at 56³ when paused and 20³ during playback, displayed logarithmically. The two projections share a scale within each frame. Atmos reconstructs a 96³ volume on import. Each recipe carries a stable shape seed and optional `params.outflow` with `eastM`, `southM` and dimensionless `spread`. Consumers that drop this extension lose the upper deformation.

## Seasonal snow, ice and precipitation

[Snow line](README.md#follow-the-snow-line) asks where precipitation can accumulate, which patches last through the warm season and how those deposits affect the next parcel. [Planetory's terrain generator](https://github.com/oscar-green/planetory/blob/main/src/generator/tectonic.ts#L981-L1023) suggested accounting for moisture lost on the way over terrain. Planet Lab implements this independently using the actual curved 48-hour wind path. With seasonal forcing active, an intervening ridge higher than both source and destination reduces that source's contribution by exp(−0.48 × excess height in km). Moisture picked up on the near side remains available. In the [controlled ridge test](test/deposits.test.js), a 3 km ridge leaves less than 30% of the flat coast's supply in the lee. Supply on the ocean side stays unchanged.

### A bounded seasonal cycle

1. [Build a cycle](src/deposits.js) once per estimated surface mask. Sample eight equally spaced analytic wind and weather fields over one orbit. Use the same terrain and Hydros columns as the live field, with currents and local storm overrides omitted during initialization. The reference side receives the same seasonal forcing. A year counts 24-hour days, independent of the planet's spin. The northern warm season peaks a quarter of the way around the orbit.
2. Estimate surface delivery from cloud cover, moisture, lift and vertical development, capped at 8 kg/m² per day. Partition rain and snow across a four-degree transition around freezing in the common thermal coordinate. Ground temperature includes elevation, stellar heating and a latitude term modulated by axial tilt. Methane uses a 90.69 K phase boundary and 0.18 K per proxy degree. Parcel air temperatures retain the narrower Atmos input limits. Neither rate is a resolved cloud fallout calculation.
3. Vary retention with aspect, signed rise and two seeded scales of noise in body coordinates. Average nearby land delivery along crowded polar rows before accumulation. A cold, vapour-free land cell cannot accumulate snow. Liquid water can still freeze. The Hydros methane case has sinking solids, so the experiment allows land snow and skips floating methane ice.
4. Reuse the eight samples over four passes. Existing cover reduces heating, positive warmth melts the store and exposed snow loses a small amount to sublimation. Cap each store at 2,400 kg/m². Save the final eight states and their minimum. “Persistent” means surviving those eight samples. The model omits glacier transport, long-term climate drift, a conserved global water budget and a stellar energy balance.
5. Interpolate the saved cycle by absolute time, including across the year boundary. The same seasonal deposit field repeats even while live weather evolves. Individual live showers do not accumulate a history. Snow cools the lower air and reduces lift. Melt and sublimation return a moisture supply on undrained ground. Ice limits evaporation, currents and wave energy. Recompute parcels and upper transport while preserving the underlying wind and site IDs.

### Sampling and cost

The v1 field ZIP adds optional `sides[].precipitation` grids for both sides during seasonal comparisons or in the precipitation view. Each row has rain and snow rates in kg/m²/day. Estimated sides also export `sides[].deposits` with snow mass and its annual minimum in kg/m², snow and floating ice fractions, snowmelt in kg/m²/day and both minimum cover fractions. Read channel names from `grids`. The estimated sea ice fraction acts on the remaining open area. Read total floating ice from the surface grid's `ice` channel. For a local sample use `planet.parcelAt(id, xyz).local` and [precipitation](src/deposits.js). The seven-channel seasonal cache occupies about 1.78 MiB per distinct estimated mask at 128 × 65.

At seed 1729, tick 64, site 100 changed from a forced layer to a shallow layer. At tick 784 both were forced layers. At tick 2,944 the original 29.99 kg/m² returned, with different live weather. The [tests](test/deposits.test.js) also compare a cold restart at tick 1,000,001.5 and check the seam, both poles, dry air and methane.

One local Node 26.14.0 run of `node planet/scripts/timing.js` compared Snow line with estimation off and with B enabled. The first pair after model construction took 146 and 383 ms respectively. Median subsequent paired field times were 69.5 and 71.5 ms. Median seeks took 146 and 151 ms. These exclude projection and rendering. Small timing differences depend on machine load. The provider computes deposits and lower weather. The existing Vulkan upper-layer kernel matched the JavaScript Snow line target within 0.000023 maximum absolute error. Ray integration remains untested.

## Evidence

[Measured run](examples/measure.json), seed 1729, terrain 27, tick 64. The three counts per experiment are cloudy sites A, cloudy sites B and changed classifications including clear air.

| Surface comparison | A | B | Changed |
| --- | ---: | ---: | ---: |
| Drained to mixed coast | 188 | 272 | 153 |
| Flat to raised coast | 247 | 239 | 108 |
| Cold to warm ocean | 245 | 385 | 257 |
| Snow line, reference to estimated deposits | 260 | 247 | 31 |
| Cold to ice cover | 220 | 113 | 154 |
| Cold to warm methane | 115 | 127 | 20 |
| Dry plateau or bare rock | 0 | 0 | 0 |

The global count hides the terrain effect. For sites with more than 0.2 km of signed rise, raising relief changed 65 cloudy sites to 89 among 117 windward opportunities. Among 130 descending sites the count fell from 61 to 28. Extending the moisture footprint and adding warm land lift raised the mixed coast's cloudy inland count from 32 to 59 of 137 sites with at most 1% wet fraction.

At site 152 on the mixed coast, changing the upper offset from −80 to +80 m/s moved the extinction centroid in the top 30% of the 96³ grid from −2.17 to +2.89 km east. The cloud top stayed at 7.27 km above launch and integrated extinction changed by less than 0.1%.

Local Node timings are medians over eleven sequential ticks after three warmups. Computing the fluid pair and its 1,024 site evaluations took about 54 ms for one layer and 72 ms for two. Two 210 px globe projections added 84 and 88 ms respectively. The analytic pair took about 52 and 68 ms before projection. These small differences between solvers are within the range where machine load matters. Timings exclude the inspector, cold seek, browser layout, GPU work and Ray. Run `node planet/scripts/measure.js` to repeat.

### Playback and long seeks

Run `node planet/scripts/timing.js` for paired CPU timings. Each playback column is the median of nine draws at thirds of a tick after three warmups. Seek medians cover ticks 1,000,001, 64 and 4,000,000,000. Projections measure two 210 px globes without trails, inspector or layout. Node 26.14.0, seed 1729, local machine.

| Scenario | Fields and 1,024 sites | Weather projection | Wind projection | Seek, fields only |
| --- | ---: | ---: | ---: | ---: |
| Mixed coast with trades | 63 ms | 79 ms | 9 ms | 135 ms |
| Narrow jets with P1 | 84 ms | 152 ms | 12 ms | 252 ms |
| Fast jets | 100 ms | 149 ms | 12 ms | 158 ms |

In a separate headless Chromium run, timing ten intervals between completed right-globe pixel uploads after warmup gave 4.9 updates/s on Narrow jets and 4.0 on Fast jets in Weather. Wind trails reached 9.4 on Narrow jets and 11.0 on Mixed coast with trades. The page requests a draw every 90 ms. These approximate rates include both globes and the browser's playback work. They do not measure the Vulkan kernel or Ray.

## Handoff

Use `experiment(params, {terrain, source})` in [model.js](src/model.js). Both overrides are optional. Terrain supplies wet flags and heightKm arrays in grid order, plus a direction sampler for rendering. Source supplies warm, cold and ice records with species, temperature, exposed ice, frozen fraction, evaporation and normalized supply. Follow [inputs.js](src/inputs.js) for the fields. Species must agree with the selected Atmos profile.

```js
import { experiment, preset } from './planet/src/model.js'
import { cloud } from './atmos/src/volume.js'

const run = experiment(preset('Mixed coast'))
const [, planet] = run.frame(64.5)
const site = planet.parcelAt(123456, [0.6, 0, 0.8])
if (site.recipe) {
  const { seed, params } = site.recipe
  const volume = cloud(seed, params, 96)
  console.log(volume.origin, volume.step, volume.state.kind)
}
```

Pass a stable uint32 opportunity ID and a unit direction. The provider owns placement density, spacing, identity and lifetime. Sample the continuous field before deciding on a cloud. Avoid interpolating categorical cloud names or selecting the nearest gallery site. Use local X east, Y up, Z south. Heights are relative to launch. Add terrain height once on the solid worlds. A pressure deck needs a provider-supplied reference altitude.

[Field ZIP](src/packet.js) contains a versioned manifest and little-endian float32 files. Each file is row-major, longitude fastest, with interleaved channels listed in `grids`. Longitude runs from +X toward +Z in 128 steps, wrapping without a duplicate meridian. The 65 rows include both poles from −Y to +Y. The [Rust sampler](../atmos/modules/flow.rs) describes the raw nine-channel wind grid. Temperature and humidity in this common input precede the boundary and species conversions. Use the local recipe for actual parcel units. Surface files add liquid fraction, ice, height, supply, fetch, rise, temperature and current. Upper files hold tangent XYZ m/s, source and veil. The manifest references each grid by side and includes the evaluated recipes. Giant ground height is unknown.

[The Vulkan stage](../vulkan/mundus.comp) computes upper transfer and transport from supplied lower-layer samples. On the reference mixed coast, maximum absolute error was 0.000036 across both channels. The provider still supplies lower weather, surface response and parcel decisions. [Atmos volume reconstruction](../vulkan/ENGINE.md#compute-buffers) is a separate stage. Ray retains lighting, material mapping and level selection. Integration with the worker remains unverified.

## Between decks

The giant presets have a second time scale. Select **Between decks** to fly through a local realization of the forced fluid at the selected site. The weather tick stays fixed. Flight time controls a short northward camera path and advection by lower and upper winds, in seconds. The analytic and forced parcel profiles below still compare the two models. The flight uses the forced side only.

[The sampler](src/deck.js) builds a local, kilometre-scale density field from the site's seed, humidity, ascent, cover and upper veil. A softened inverse of the coverage field opens gaps with height-dependent edges. High streaks follow the upper wind and vanish in single-layer mode. The middle layer uses the planet's palette. A change to the camera or light leaves the density intact. This is a local detail model. It does not stitch neighboring sites or resolve a new set of pressure levels. The streaks suggest ice and the towers suggest convection. The phase of each rendered feature is not diagnosed independently.

Some dark openings in Jupiter's cloud deck are called [hot spots](https://science.nasa.gov/svs/jupiters-hot-spots-6/). In this experiment optional lightning adds a seeded glow behind the middle layer. This is an illustration of visibility through gaps. Charge separation and lightning rates are outside the model.

### Light and the descent limit

Relative height is in kilometres above the middle reference level. The [Atmos bulk column](../atmos/src/bulk.js) supplies scale height H from pressure, density and gravity. A constant H and a prescribed reference optical depth give τ(h) = τ₀ exp(−h/H). The ray march integrates gas and cloud attenuation and adds approximate scattered light. Two forward samples estimate local cloud shadowing. Thin haze near the deck, cloud colors and lighting gains are illustrative.

The steady light proxy uses incident flux F, with μ equal to the sine of solar elevation. The direct plus diffuse estimate is F × (0.84 exp(−τ/μ) + 0.16 exp(−0.52τ)). The coefficients are artistic assumptions. The descent limit uses this smooth gas profile so a passing cloud or lightning event cannot move it. The default **Night level** of 4 sets an illustrative threshold of 10⁻⁴ F. Pass a positive reference flux below F as the fourth argument of `lightColumn` to supply a host threshold in the same units. The function returns the crossing height in `limit`. The preview clamps the observer there. Ray would have to enforce its own travel limit with the actual sky reference.

The model stores unclipped linear RGB separately from the display transform. **Display gain** in stops changes only that transform. At large depths, the extrapolated scale height, diffuse tail and resulting kilometre readouts should be treated as sensitivity tests. Actual airless night brightness depends on the environment.

### Spectral target for later work

Keep the Splativerse target of **300–2500 nm** in mind when replacing preview optics. Studies already has [2,201 inclusive samples at 1 nm spacing](../atlas/spectral.js). Preserve the underlying density, temperatures, particle sizes and light paths separately from display colors. Future work can supply wavelength-dependent incident flux, scattering, absorption and emission and sample selected bands on demand. Keep a fixed visible reference for the travel limit when inspecting other wavelengths. The current flight is broadband. No spectra have been inferred from its RGB values.

## Cloud splats

The [local export](src/splats.js) fits [free full-covariance Gaussians](../atmos/BODIES.md) to three-dimensional extinction. The profile export selects the Atmos parcel at site B, including upper deformation. The flight export samples a 48 km square around the current flight position on two independent 64³ grids. Middle density uses the same 2.35 km⁻¹ coefficient as the ray march. The upper streaks use an illustrative 300 m vertical standard deviation around 13 km, normalized to the chosen vertical optical depth. One-layer flight exports only the middle volume.

Each part is a little-endian float32 input for [volume.comp](../vulkan/volume.comp). Read the grid and dispatch groups from manifest.json. The 24-float header has grid size at index 1, origin at 2–4, step at 5–7 and zeros elsewhere. Each following row holds XYZ metres, six symmetric covariance entries in m² and integrated extinction in m². A zero count describes empty space and needs no dispatch. The two passes use n³ scratch words and n³ output floats. The [shared runner](../vulkan/ENGINE.md) can reconstruct the default middle example after extraction.

```sh
vulkan/build/kernel vulkan/build/volume.comp.spv middle.bin 262144 262144 13 4096 > middle.f32
```

Sum coincident media in optical depth. Use either the parcel or the corresponding local flight representation. Adding both would count cloud twice. Ray retains the sun map, self-shading, display exposure and LOD selection. Neither the preview light nor lightning is part of the Gaussian weights. IDs identify opportunities. Refitted kernel indices do not track individuals across frames.

The README examples yielded 1,182 parcel, 778 middle and 5,917 upper Gaussians. Vertical transmission mean absolute errors against the source grids were 0.77, 2.91 and 3.95 percentage points respectively. The manifest counts rays above 80% source transmission and how many drop below or equal to that threshold after fitting. Middle gaps lost 122 of 2,728. A smaller matched budget of 289 kernels lost 181. Upper gaps lost 261 of 2,476. These measurements describe one direction. A good integrated weight alone cannot guarantee open paths to the sun. Vulkan reconstruction agreed with the JavaScript fit within 3.5 × 10⁻⁶ relative L2 across these cases. Node and Chromium fit the same counts with small floating-point differences. Freeze the binary input when exact interchange matters.

## Vertical chemistry boundary

[Atmos columns](../atmos/src/parcel.js) evolve pressure, parcel and environmental temperature, vapor and condensate with height. Each column has a fixed carrier mixture and one selected condensable. Liquid water, liquid methane and methane ice are separate experiments. The middle and upper flight layers are optical and dynamical descriptions. Their colors do not identify a chemical species.

A future multi-species column should sample one common pressure and temperature profile, maintain a separate vapor and condensate budget for each species, exchange those budgets between levels, and tag the resulting splats with material and particle properties. Chemical reactions, photochemistry and simultaneous condensation decks remain open. Keep these decisions independent of Ray's self-shading.

## Wind sea and swell

[Run the comparison](README.md#watch-swell-arrive-in-calm-air) · [Regional energy](src/waves.js) · [Local transport and limitations](../hydros/TRANSFER.md#energy-transport)

**Can waves arrive in calm air?** At Mixed coast site 152, tick 64, the two sides below share the same terrain, wet mask, circulation and current. Local shelter removes wind input at the receiver on B. It leaves the offshore history intact. All values are model outputs.

| Observation | Exposed A | Sheltered B |
| --- | ---: | ---: |
| Surface wind, m/s | 14.18 | 0 |
| Regional wind sea, J/m² | 238.48 | 0 |
| Regional swell, J/m² | 331.26 | 331.26 |
| Regional significant height, m | 0.965 | 0.736 |
| Hydros incoming swell power, W/m of crest | 2742.50 | 2742.50 |
| Hydros local wind power, W/m of crest | 34.58 | 0 |
| Hydros outgoing power, W/m of crest | 2775.56 | 2740.98 |

### What the globe measures

- **Wind fraction** converts lower-layer wind into a surface forcing for both local and distant sources. The default 30% and the 36 m/s cap are study choices. The local wind sea uses speed relative to the following current. Input power scales with Hydros gas density and the cube of speed, with a drag factor of 0.0013 and an illustrative coupling of 0.006. Growth time is limited by upwind open liquid and capped at three hours. The displayed fetch is the reach along the wind bearing within the sampled horizon. It is independent of the moisture fetch used for clouds.
- **Swell input** weights energy generated by past winds in eight incoming directions. At each grid point, trace great circles upstream for up to eight six-hour intervals. Use Hydros group speed at a representative wavelength of 120 m for water or 40 m for methane, adjusted by the local along-path current. Project the source wind onto the tangent at the source. Attenuate each contribution by viscous loss, a 36-hour decay scale and partial ice cover. Stop at land, at least half ice cover or the antipode. Keep scalar energy separate from net flux so crossing seas can carry energy even where the arrows cancel.
- **Time** uses the same absolute lower-wind solver and controls as the clouds. A separate cache holds at most nine wind grids on even ticks. Interpolate Cartesian winds between them before evaluating the source. Pre-epoch sources are absent. Currents, shores and ice are frozen at the receiving epoch for the trace. Wave energy does not feed back into the atmosphere or thermal history.
- **Basin depth** sets a common reference depth. For summed wave energy E per unit area, liquid density ρ and gravity g, the regional significant height is Hs = 4√(E / (ρg)). Cap Hs at the smaller of 65% of depth and 7% of wavelength, retaining incoming swell first. The finite grid can miss narrow channels, islands and barriers. This is a directional estimate with no reflection, refraction around headlands or conserved global ocean budget.

### Local profile and interchange

The inspector runs the [Hydros solver](../hydros/src/transport.js) on a 250 m square at zero thermal exposure and wave time zero. It uses regional swell as the incoming boundary and grows wind waves over the local transect. Consequently its outlet height can differ from the regional estimate, which allows a much longer wind fetch. The recipe reduces crossing seas to a single net swell direction, falling back to wind direction when flux vanishes. Only following current enters the local solver. **Shelf depth loss** applies to this transect alone. Set the wave clock in Hydros to inspect individual crests. The globe's clock advances weather in three-hour steps.

```js
const run = experiment({ ...preset('Mixed coast'), left: 'mixed', shelter: 100 })
const [, side] = run.frame(64)
const site = side.parcelAt(152, side.sites[152].xyz)
const sea = side.field.waves?.sample(...site.xyz)
const hydros = side.field.waves?.recipe(site)
```

The wave grid is lazy. Airless worlds, pressure decks and drained sides omit it. A dry point returns null, while a frozen basin can return a valid zero. In the wave view, **Field ZIP** adds optional side-specific wave grids to the v1 manifest in the same order and frame as the wind. Each little-endian float32 row holds wind sea and swell energy in J/m², three Cartesian swell flux components in W/m, fetch and depth in metres, and surface wind speed in m/s. The side's `waveModel` gives wavelength, period, group speed, gas density, liquid density times gravity and shelter percentage. For point sampling, bilinearly interpolate, reject wet fractions below half, divide by wet fraction and project flux back onto the tangent plane. Other views retain their original grid sets.

On one local Node run, computing both wave grids after assembling each matched Mixed coast frame took about 211 ms on first access and 54 ms median for 11 subsequent integer ticks after three warmups. This excludes weather generation for the receiving tick, rendering, local Hydros profiles and engine work. The [CPU tests](test/waves.test.js) include an isolated pulse crossing the zero meridian, land and ice barriers, a fractional seek after tick 1,000,001 and the Hydros power balance. The existing Planet Lab Vulkan kernel still handles upper atmospheric transfer only.
