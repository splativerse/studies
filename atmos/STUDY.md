# Atmos 1 · Measuring cloud structure and light

See [the current study](BODIES.md) for overlapping kernels, packet differences and the 35% humidity case. The original single-cloud experiment below describes the fixed-block reference with uncoupled illumination. See [Systems and adaptive fitting](SYSTEMS.md) for current controls, group data, revised heating, compression, precipitation and exometeorology. The original preset recipes retain the conditions used for this table.

## Question

How much of a cloud's structure survives when one Gaussian replaces each occupied 3D block? A useful approximation must preserve gaps where sunlight passes through, even when those gaps are invisible from the camera. Keep the density and the appearance separable so a learned fit can be evaluated with a new camera, a different star angle or an independent scattering model.

## Physical model

**Initial state.** The water experiment uses dry air with an optional CO₂ mole fraction. The methane experiment uses nitrogen with optional argon. The dry gas constant and heat capacity follow from mole-weighted molar mass and molar heat capacity. These are ideal gas approximations with fixed heat capacities. Water input temperature is in °C, methane input temperature in K, pressure in hPa and humidity in percent over the selected liquid. The calculation uses SI units.

With molecular mass ratio ε = Mᵥ/Mdry, vapor pressure e = RH × eₛ(T) for fractional RH, and mixing ratio r = εe/(p−e), virtual temperature is Tᵥ = T(1+r/ε)/(1+r). Density is p/(Rdry Tᵥ). A separate sensible heat flux H warms a 250 m launch layer for 900 seconds. Specific energy is 900 H/(250 ρ) in J/kg. The parcel receives this energy divided by dry heat capacity as a temperature increment at fixed vapor mixing ratio. Heat can come from absorbed sunlight or an internal source. The user supplies the net flux. This experiment has no closed planetary energy budget.

**Ascent.** Ambient temperature follows the specified lapse rate until the inversion, then warms by 4 K for water or 1 K for methane over 500 m and levels off. Ambient relative humidity stays constant. The solver integrates hydrostatic pressure with virtual temperature in 25 m steps. The dry parcel follows Poisson's relation. A bisection in pressure finds the lifting condensation level where the dry parcel would saturate. The solver switches there to a liquid pseudoadiabat using fourth-order Runge–Kutta.

The [MetPy moist lapse equation](https://unidata.github.io/MetPy/latest/api/generated/metpy.calc.moist_lapse.html) supplies the form of the saturated pressure derivative. Water uses the [Bolton saturation pressure fit](https://doi.org/10.1175/1520-0493%281980%29108%3C1046%3ATCOEPT%3E2.0.CO%3B2) and constant latent heat. The default air constants are 287.05 and 1004.67 J/(kg K) for the gas constant and specific heat, respectively.

**Convection.** The parcel must reach its forced lift unless a domain boundary intervenes. Beyond that, it rises while g(Tᵥ,parcel/Tᵥ,environment − 1) is positive. A heated parcel can rise from rest even at zero imposed lift. A neutral unheated parcel needs an initial displacement. The positive work diagnostic sums positive buoyancy over the traveled height. It excludes inhibition and kinetic overshoot and is distinct from a full sounding CAPE calculation. The height graph can continue beyond the actual stop to illustrate the hypothetical continuation. Only the shaded interval contributes droplets. A parcel that never reaches saturation produces exactly zero extinction.

**Methane experiment.** The [Huygens overview](https://www.esa.int/esapub/sp/sp1278/sp1278web_extract.pdf) and [NASA Titan thermal environment](https://tfaws.nasa.gov/wp-content/uploads/TFAWS23-AT-15-Presentation.pdf) motivate a nitrogen atmosphere near 94 K, 1.47 bar and 1.35 m/s². The [NIST methane phase data](https://webbook.nist.gov/cgi/cbook.cgi?ID=C74828&Mask=4) give a triple point near 90.67 K and 0.1169 bar and an enthalpy of vaporization of 8.519 kJ/mol near 99.54 K. A constant-latent-heat Clausius–Clapeyron approximation uses these anchors. The launch humidity, flux and temperature profiles are experimental choices. High humidity intentionally favors cloud formation. The argon mixtures are fictional. Extrapolated dew points below the liquid limit are hidden.

**Limits.** [Deep atmospheres](SYSTEMS.md#deep-atmospheres) use their own column heights, pressure limits and methane frost calculation. In the original studies, ascent ends at 14 km or when the parcel reaches 235.15 K for supercooled water or 90.67 K for methane. The final profile row can lie one integration step past a boundary for interpolation. Liquid saturation can be extrapolated for the ambient virtual temperature and hypothetical dry LCL. Treat the resulting very cold diagnostics cautiously. Ice, supersaturation, precipitation, nucleation, momentum, entrainment and gas nonideality are omitted. Dilute pseudoadiabatic assumptions weaken in vapor-rich cases. The ambient humidity and inversion prescription need not be self-consistent on every planet. No equilibrium or weather forecast is implied.

## From a parcel to an image

Pseudoadiabatic ascent removes condensate. The original presets retain 24% of the diagnosed loss in vapor mixing ratio times dry gas density. This is a tunable visual assumption. The parcel column gives a liquid path and a reference optical depth before the 3D mask. They do not describe an average over the finished cloud.

A reproducible integer stream places four to thirteen overlapping plumes in new seeded samples. Legacy samples use eight. The fraction of cloud depth reached by free rise and the ratio of depth to lift width control the transition from a sheet to buoyant lobes. Differential wind advection over an assumed 100 s bends the cloud along X. Four scales of seeded 3D simplex noise modulate the boundary and the interior. The 3D structure is procedural. Only the vertical envelope and water supply come from the parcel solver. Reusing a seed holds the underlying random pattern fixed.

Following [Wood's liquid path and optical depth derivation](https://faculty.washington.edu/robwood2/wordpress/wp-content/uploads/2014/06/optical_depth_relations.pdf), the extinction coefficient is 3 LWC / (2 ρliquid rₑ) with mass concentration in kg/m³, radius in metres and liquid density approximated as 1000 or 450 kg/m³. This uses the large-particle geometric optics approximation for both liquids. The droplet size and optical assumptions for methane are illustrative.

The renderer integrates Beer–Lambert attenuation along pinhole rays using trilinear samples. An independent solar pass accumulates optical depth to voxel centers. Five attenuation scales, sky fill and a bounded forward lobe approximate scattered light. The method draws on [Wrenninge, Kulla and Lundqvist](https://fpsunflower.github.io/ckulla/data/oz_volumes.pdf) and the [Henyey–Greenstein phase function](https://www.pbr-book.org/4ed/Volume_Scattering/Phase_Functions). The coefficients, horizon warmth, amber and blue backgrounds and tone curve are display choices. These are broadband previews without spectral absorption or a full radiative transfer solution. Incident flux scales the light, with linear gain 2 raised to the exposure in stops. Nothing is baked into the extinction array.

**Inside** renders a vertical X–Y section through the chosen Z plane. Alpha is 1 − exp(−100 σ), representing a 100 m uniform path. Gold intensity depicts the approximate local light. Changing the slider changes which section is measured by the alpha metric. Direct transmission error always uses the whole 3D reference.

## Gaussian baseline

For each disjoint block, compute the extinction-weighted position and full covariance of cell centers. Add the diagonal cell-interior variance Δ²/12. The mass is the sum of extinction times voxel volume. Multiplying each normalized 3D Gaussian by that mass yields inverse metres. This parameterization can be relit and preserves integrated extinction. An empty block emits nothing.

Reconstruction samples each kernel to 3.5 standard deviations in Mahalanobis distance and normalizes again on the discrete lattice. Both fields then run through the same lighting and ray integration. View-dependent splat rasterization, depth sorting and renderer-specific opacity conversion are outside this comparison. A surface-oriented [3D Gaussian splatting renderer](https://repo-sam.inria.fr/fungraph/3d-gaussian-splatting/) needs an adapter for these volumetric weights.

### Budget experiment

Run `npm run study` to measure seed 1729 at 96³. Each case averages six 160 × 160 views, azimuths 60° apart, alternating pitch +0.32 and −0.18 radians. Alpha MAE averages absolute differences in eight-bit alpha divided by 255 over the union of visible pixels in each pair. Direct transmission MAE averages |exp(−τref) − exp(−τfit)| over reference cells weighted by reference extinction. Empty cases score zero. The table reports percentage points of the 0–1 range.

| Base case | Block | Gaussians | Alpha MAE | Direct transmission MAE |
| --- | ---: | ---: | ---: | ---: |
| Cloud onset | 2³ | 12,381 | 0.34 | 0.10 |
| Cloud onset | 4³ | 1,911 | 1.25 | 0.52 |
| Cloud onset | 8³ | 345 | 2.83 | 0.79 |
| Marine layer | 4³ | 3,553 | 1.92 | 6.47 |
| Methane over Titan | 4³ | 2,631 | 0.98 | 0.38 |
| Dry boundary | 4³ | 0 | 0 | 0 |

The shallow layer is a good stress case for an objective based only on silhouettes. A future model can test improvement at matched primitive counts using both errors and unseen sun directions. A single seed and synthetic images cannot establish generalization to observed clouds or speed in another renderer.

### Checks against published examples

The automated tests compare a 33 °C parcel at 943 hPa with 28 °C dew point against the [MetPy LCL example](https://unidata.github.io/MetPy/latest/api/generated/metpy.calc.lcl.html). The calculated pressure is about 877.56 hPa versus 877.03 hPa in the reference. Moist ascent from 5 °C at 925 hPa differs by less than 0.02 °C at the five [MetPy example pressures](https://unidata.github.io/MetPy/latest/api/generated/metpy.calc.moist_lapse.html) between 850 and 200 hPa. The latter checks the mathematical derivative beyond the renderer's liquid cutoff. These checks address the Earth parcel calculation only.

## Interchange and training

All binary arrays are headerless little-endian on the supported x86-64 build. Read dimensions from the manifest. The frame is right-handed, Y up, with metres relative to the starting level. The origin is the minimum corner. Voxel (i,j,k) lies at origin + step × (i+0.5,j+0.5,k+0.5).

| Study ZIP member | Meaning |
| --- | --- |
| recipe.json | Seed, explicit controls, grid resolution and block width for replay |
| manifest.json | Grid, diagnostics, split, frame names, poses, field of view and error metrics |
| profile.csv | Height, pressure, both temperatures, buoyancy, vapor mixing ratio and potential retained liquid |
| extinction.f32 | n³ scalar values in m⁻¹ ordered by i + n(j + nk) |
| blocks.u16 | One minimum voxel index triple per occupied block |
| gaussians.f32 | Ten floats per row, center xyz in m, upper covariance xx xy xz yy yz zz in m² and mass in m² |
| reference and gaussian | Twelve pairs of straight-alpha sRGB PNGs on a transparent background |

Poses are camera-to-world matrices stored as rows with local −Z forward, +Y up. The centered principal point and square pixels give focal length width / (2 tan(camera_angle_x / 2)). The camera angle is in radians. Sun elevation is in degrees, toward (−cos θ, sin θ, 0). Diagnostics use metres, pascals and kelvin except water dew point in °C. The energy and positive work fields are J/kg. The path is kg/m².

The corpus script creates 64³ grids with 4³ blocks for every study base and seven seeds. Each occupied block adds one row of 64 floats to patches.f32, with X fastest. The corresponding row in blocks.u16 anchors local offsets. Retain step sizes for anisotropic cells. Transform covariance into local units by dividing each entry Cᵢⱼ by stepᵢ stepⱼ. The full extinction grid also supplies empty examples for occupancy. Do not treat all-zero blocks as positive Gaussians.

Train seeds are 7, 199, 381 and 1123. Validation uses 101 and 509. Seed 1729 is reserved for visual comparison and excluded from training. Its published results make it unsuitable as a blind final test. Hold out fresh seeds and entire atmospheric regimes before making generalization claims. All views of the same sample belong to one split. The supplied analytic labels offer a baseline for learning. Actual observations, a learned model, a renderer adapter and performance measurements remain separate work.
