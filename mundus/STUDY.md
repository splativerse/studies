# From a planet to a cloud

[Run Mundus](dist/mundus.html) · [Reproduce the comparison](README.md) · [Measurements](examples/measure.json)

## Starting conditions

Keep three decisions separate. A provider describes the planet, a seeded circulation determines the weather, and a local parcel determines whether a cloud can grow. Persist the resolved controls with the seed. A new release can then change the distribution of new planets without redrawing an old one.

| Input | What Mundus uses today | What a planet provider could add |
| --- | --- | --- |
| Solid body and reservoirs | Orbis relief, basin fraction and shorelines. Hydros temperature, evaporated mass and exposed ice. | Supply independent sampled maps of terrain, liquid inventory and surface phase, including seasonal ice. |
| Gas and gravity | Air with water, nitrogen with methane, four hydrogen decks, or no atmosphere. Each profile supplies launch pressure, gravity and parcel physics. | Choose the pressure level, species, abundance, gravity and validated phase range for each deck. Keep unknown composition explicit. |
| Star and orbit | The experiment takes prescribed thermal conditions. The light on the globe is fixed for comparison. | Supply incident flux and direction over time from the star and orbit. Keep orbital inclination separate from spin-axis tilt. Include eccentricity, season, rotation or synchronous illumination, albedo, internal heat and thermal lag. |
| Rotation and radius | Enter radius and jet settings. Radius converts radii per tick to m/s. | Use the provider's rotation and wind estimate to bound jet spacing. Feed an available spacing in metres through [bandScale](src/model.js) at the stated reference latitude. |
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

## Coupling and limits

1. [Orbis and Hydros adapters](src/inputs.js) supply independent grids and reference reservoirs. The mixed mask uses warm liquid below absolute sine latitude 0.48, cold liquid to 0.84 and a freezing experiment beyond it. Hydros computes evaporated mass over its own trial. Normalize positive mass by the reference vapour capacity and reduce availability under floating ice. The solid in the methane trial sinks, leaving exposed liquid.
2. [Ventus](src/ventus.js) estimates a slower current from two adjacent daily analytic wind samples lagged by one day. A one-day backtrace moves at most one meridional grid interval. Test the wet mask and exposed ice at eight points, stopping at the first blocked sample. Blend 70% of the transported properties with the local reservoir. The shoreline stays fixed. This diagnostic omits tides, continuous ocean history and a conserved ocean heat budget.
3. Sample upwind moisture along 16 three-hour steps through the current wind snapshot. This gives incoming air a 48-hour footprint over land. A signed terrain difference increases ascent on the windward side and reduces lift and humidity downwind. Warm terrain helps moist air rise. The surface changes formation without redirecting the shared planetary jets.
4. In two-layer mode the lower parcel estimate feeds an upper tracer. Four samples along an upper backtrace give a downwind veil. One layer disables this work. The upper layer has a separate eastward velocity offset. There is no independent upper thermodynamic sounding or feedback to the lower solver. The second layer represents outflow from lower clouds. Detached decks and vertically reversing winds would require more levels.
5. [Atmos](../atmos/src/parcel.js) evaluates saturation, buoyancy, depth and condensate. The [volume generator](../atmos/src/volume.js) interpolates profile condensate vertically. It applies the lower shear and smoothly blends in differential upper displacement above the lower quarter of the cloud. Transfer and incoming veil broaden the crown. Dividing extinction by the dilation squared counteracts the extra area. A rising cloud can change depth between ticks. No persistent droplet identities or precipitation budget are implied.

The globe uses a cheap cover proxy and illustrative surface colors. The side projections use actual extinction at 56³ when paused and 20³ during playback, displayed logarithmically. The two projections share a scale within each frame. Atmos reconstructs a 96³ volume on import. Each recipe carries a stable shape seed and optional `params.outflow` with `eastM`, `southM` and dimensionless `spread`. Consumers that drop this extension lose the upper deformation.

## Evidence

[Measured run](examples/measure.json), seed 1729, terrain 27, tick 64. The three counts per experiment are cloudy sites A, cloudy sites B and changed classifications including clear air.

| Surface comparison | A | B | Changed |
| --- | ---: | ---: | ---: |
| Drained to mixed coast | 188 | 272 | 153 |
| Flat to raised coast | 247 | 239 | 108 |
| Cold to warm ocean | 245 | 385 | 257 |
| Cold to ice cover | 220 | 113 | 154 |
| Cold to warm methane | 115 | 127 | 20 |
| Dry plateau or bare rock | 0 | 0 | 0 |

The global count hides the terrain effect. For sites with more than 0.2 km of signed rise, raising relief changed 65 cloudy sites to 89 among 117 windward opportunities. Among 130 descending sites the count fell from 61 to 28. Extending the moisture footprint and adding warm land lift raised the mixed coast's cloudy inland count from 32 to 59 of 137 sites with at most 1% wet fraction.

At site 152 on the mixed coast, changing the upper offset from −80 to +80 m/s moved the extinction centroid in the top 30% of the 96³ grid from −2.17 to +2.89 km east. The cloud top stayed at 7.27 km above launch and integrated extinction changed by less than 0.1%.

Local Node timings are medians over eleven sequential ticks after three warmups. Computing the fluid pair and its 1,024 site evaluations took about 50 ms for one layer and 67 ms for two. Two 210 px globe projections added 76 and 83 ms respectively. The analytic pair took about 52 and 69 ms before projection. These small differences between solvers are within the range where machine load matters. Timings exclude the inspector, cold seek, browser layout, GPU work and Ray. Run `node mundus/scripts/measure.js` to repeat.

## Handoff

Use `experiment(params, {terrain, source})` in [model.js](src/model.js). Both overrides are optional. Terrain supplies wet flags and heightKm arrays in grid order, plus a direction sampler for rendering. Source supplies warm, cold and ice records with species, temperature, exposed ice, frozen fraction, evaporation and normalized supply. Follow [inputs.js](src/inputs.js) for the fields. Species must agree with the selected Atmos profile.

```js
import { experiment, preset } from './mundus/src/model.js'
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
