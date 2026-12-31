# Atmos · Testing how light travels through a fitted cloud

## Reproduce the horizontal stripes

Open [Cloud atlas at 35% humidity](https://splativerse.github.io/studies/atmos/dist/atmos.html#lift35) or load [the recipe](examples/lift-35.json). The 35% label is relative humidity. Forced lift here is 4 km, lapse rate 9.5 K/km, seed 1729. Move the divider to see each field in full. Switch **Gaussian fit** between **Adaptive blocks**, **Free · matched count** and **Free centers**. Try **Internal light preview** and **Inside** with the same orbit or section. The internal light is a diagnostic. Exported PNGs always use the sun.

![Left to right, raw extinction render, adaptive partition with visible horizontal stripes, overlapping full-covariance Gaussian fit](examples/humidity-35.jpg)

From left to right, the same 96³ source field, the former adaptive fit and the new default. The reference has finer wisps. The stripes in the middle follow shared partition boundaries. Each block previously contributed just one fitted kernel, even when the underlying extinction continued smoothly across the boundary.

| Fit | Count | Opacity error, front | Opacity error, six views | Vertical roughness | Solar transmission error |
| --- | ---: | ---: | ---: | ---: | ---: |
| Adaptive blocks | 608 | 2.325 pp | 2.189 pp | 0.14273 | 1.226 pp |
| Free, matched count | 608 | 2.107 pp | 2.190 pp | 0.01122 | 0.867 pp |
| Free centers | 2,755 | 1.204 pp | 1.226 pp | 0.00849 | 0.591 pp |

Run `npm run lift` for [three cases](examples/lift-results.json). Opacity uses mean absolute error over the union of visible pixels in 360² renders. Yaw starts at 0.18 radians and advances in 60° steps at pitch 0.21 and zoom 1. Direct light transmission compares exp(−τ) throughout the field, weighted by original extinction. The central lamp can be buried in dense cloud, making its direct transmission error very small even with visible scattering differences.

Vertical roughness sums absolute second differences of the layer totals of fitted minus original extinction, divided by total original extinction. It flags abrupt changes with altitude and can miss localized artifacts. At 608 primitives this measure falls 92% while six-view opacity is effectively tied. The higher-count fit takes longer and improves both. These results characterize a deterministic experiment with one seed. They cannot predict renderer throughput.

## Fitting in three dimensions

The atlas retains the raw extinction field. The default allocates ceil(occupied samples / 36) kernels. The matched option uses the adaptive budget of ceil(0.28 × occupied 4³ blocks) and discards the partition information. A seeded draw favors optically significant locations with sampling weight 0.25 + min(1, σ Δy) in occupied cells. Initial centers have independent subvoxel offsets and widths of 1.3 to 2.45 sample intervals.

Six iterations share each sample among overlapping kernels in proportion to their current extinction. Weighted moments update the center, full covariance and integrated optical mass. Each diagonal receives a floor of 0.035 cell². The implementation evaluates only within 3.5 standard deviations and restores total integrated extinction after each pass. Sparse isolated wisps outside all supports may be missed. Both views use the same finite grid and ray marcher. Sampling error can still occur.

The recipe stores −1 for free centers and −2 for matched count. The ZIP contains original **extinction.f32** and fitted **gaussians.f32**. The latter has ten little-endian float32 fields per row, x, y, z in metres, Cxx, Cxy, Cxz, Cyy, Cyz, Czz in m², then integrated extinction in m². The free fits omit **blocks.u16**. A unit-integral 3D normal multiplied by the last field gives inverse metres. Its projected optical depth varies with direction. For overlapping media, sum extinction before evaluating transmission. See [Celarek et al. on volumetric rendering of 3D Gaussians](https://www-sop.inria.fr/reves/Basilic/2025/CKDWK25/Celarek2025.pdf).

## Start with the convection model

[Isolated cell](https://splativerse.github.io/studies/atmos/dist/atmos.html#isolated) opens a 160³ field. In other systems use **Cell volume** to regenerate a site from its local atmosphere after exchange. The selected volume excludes neighboring geometry. The regional overview remains a separate approximate projection. The [frontal cyclone](https://splativerse.github.io/studies/atmos/dist/atmos.html#front) now winds a comma head into two curved bands surrounding a dry slot. The shape is prescribed, inspired by [NASA's Hudson Bay observation](https://science.nasa.gov/earth/earth-observatory/extratropical-cyclone-over-hudson-bay-88566/). Old isolated and frontal recipes produce updated geometry.

A 25 m vertical parcel profile supplies condensate. The [launch layer](SYSTEMS.md#where-the-updraft-begins) sets the character of the cloud base. The cell export includes the local source mass, pressure gradient and foot dimensions. Eleven staggered plumes contribute bubbles and smaller lobes. Local radius sets vertical size. Four scales of noise erode the resulting envelope. Older parcels drift farther from a fixed emitter, with displacement from wind speed over up to 220 seconds plus differential advection from shear. Uniform wind moving the whole emitter would instead shift the cloud together. These are procedural snapshots.

**Density field** keeps that source. **Gaussian bodies** and **Metaballs** use lobe centers and scales from the generator. Resolve offsets along and across the wind, subtract slope × vertical offset from the along-wind component, divide each component by its corresponding radius and sum their squares to get q. Within q < 1 the Gaussian profile is exp(−4.5q) and the compact profile is (1 − q^(hardness/2))². Outside the support both vanish. Four alternating sweeps of nonnegative coordinate descent fit overlapping amplitudes in inverse metres. The fit is normalized to the integrated reference extinction. Hardness controls falloff independently of amplitude. [Generalized exponential splatting](https://arxiv.org/abs/2402.10128) motivates a separate shape parameter. The compact polynomial here is a different kernel.

**Detail** adds corrections where residuals peak at three scales, 5.8%, 3.2% and 1.7% of the geometric mean domain extent, subject to sampling limits. Each local projection weights error by 1/(1 + 250 m × σ). The amplitude step is peak extinction × 2^(−2 − quality/18), multiplied by 1, 2 and 4 from large to small bodies. This borrows the idea of different precision for different scales from [JPEG quantization tables](https://www.itu.int/itudoc/itu-t/com16/tiff-fx/docs/tiff6.pdf#page=97). There is no DCT or encoded JPEG stream. Corrections can be negative. Sum all weighted profiles, clamp once at zero, then apply the recorded gain. Sending negative weights as individual alpha splats would be incorrect.

**Internal light** uses an octant sweep from a point inside the volume and a heuristic scattering response. Run `npm run profiles` to compare [three seeds, six views per seed](examples/profiles.json) at 96³. For seed 1729, the 475 compact bodies at hardness 2 have lower vertical roughness than 1,389 fixed-block kernels (0.042 versus 0.528), but worse opacity error (11.26 versus 2.18 percentage points). Medium to fine detail improves solar transmission error from 0.526 to 0.482 points while premultiplied lamp RGB error rises from 0.0566 to 0.0589. Extra detail has no general guarantee of better lighting.

**Export group** includes the original cell field when viewing a cell. **cell.json** contains the site, grid, heading, body geometry and any fit coefficients. In reference mode the body list describes the underlying lobes before erosion. **approximation.f32** accompanies a selected fit. Arrays use x + n(y + nz) with centers half a step from the minimum corner. The group recipe replays weather and time. The manifest separately records the selected site, fit and light. Regional Gaussian rows, where present, describe only the overview. These studies run independently of Ray.

## Before condensation

[Edit atmosphere](https://splativerse.github.io/studies/atmos/dist/atmos.html#atmosphere) accepts dry ratios by mole or mass. Mass inputs are divided by molecular mass before normalization. Sweeping one gas preserves the other gases' relative abundances. The model uses molar averages of molecular mass and heat capacity, then converts to a specific gas constant and mass-specific heat capacity. Compare [Cantera's composition and thermodynamic properties](https://cantera.org/stable/python/thermo.html) and the NIST gas data for [nitrogen](https://webbook.nist.gov/cgi/cbook.cgi?ID=C7727379&Mask=1), [carbon dioxide](https://webbook.nist.gov/cgi/cbook.cgi?ID=C124389&Mask=1) and [hydrogen](https://webbook.nist.gov/cgi/cbook.cgi?ID=C1333740&Mask=1). Constant representative heat capacities near 300 K are rough estimates for cold mixtures. Humidity supplies vapor separately. Only a single condensable is modeled. Arbitrary blends have no calibrated warm rain law.

Hydrostatic pressure loss weights the mean temperature over the chosen window, 16 km in the original studies. The displayed column fraction indicates how much of the mass that covers. P/g gives mass per area. Multiplying by 4πR² assumes a thin, uniform shell above the chosen pressure level. For a deep giant deck this counts only the gas above that level. Column heat capacity uses the launch mixture. Gravity and radius imply a spherical planet mass gR²/G.

Global absorbed flux uses orbital irradiance × (1 − Bond albedo)/4. The blackbody equilibrium temperature follows from the [planetary energy balance](https://sites.lsa.umich.edu/globalchange/lectures/energy-balance/). It omits greenhouse effects and internal heat. Local incident flux, layer or surface reflectance, sun angle and launch temperature remain independent inputs to the parcel experiment.

## Horizontal bands in a smaller region

The inspector also reports local scores. Instead of summing the entire layer, it measures the same normalized second differences in 12 × 12 columns at two window offsets, zero and six voxels. The absolute values are accumulated before combining the regions. Horizontal stripes vary along Y. Vertical stripes can vary along X or Z. These are dimensionless roughness diagnostics, sensitive to other sharp fitting errors as well. Zero means the test found no second differences.

For the case above, the horizontal score falls from 0.2263 to 0.0297 at 608 splats, an 87% reduction. X falls from 0.2027 to 0.1110 and Z from 0.1843 to 0.0869. With 2,755 kernels the horizontal score is 0.0234. See **localXYZ** in [the results](examples/lift-results.json). This comparison always subtracts the original 3D field, preserving genuine stratification in the source.

## Energetic anvils

The [anvil experiment](https://splativerse.github.io/studies/atmos/dist/atmos.html#anvil) uses a deep water-cloud parcel reaching a stable layer. [NWS storm structure](https://www.weather.gov/media/oun/spottertraining/basicspotterguide.pdf) and [overshooting tops](https://forecast.weather.gov/glossary.php?word=overshooting) motivate a flattened outflow with a compact protrusion. Positive buoyancy work, depth, the freely rising fraction and the upper wind set the spread. The generator adds a corrugated sheet and dome to the reference, then rescales the total extinction to its original sum on that grid. The shape, thresholds and rib positions are heuristic. The study does not solve ice microphysics, entrainment or a time-dependent momentum equation.

Select **Gaussian + Bézier** in a cell volume. **No subdivision** fits ordinary bubbles and curved ribs jointly. Without an anvil, this setting yields the ordinary Gaussian fit. The regional overview remains separate.

## Adaptive subdivision

The default **Subdivide +50%** lets the solver spend up to one extra body per two initial candidates. With subdivision enabled, coarse supports shrink to 78% of their radii, keeping the full length of a curved rib. Fitting errors in clear air weigh up to six times as much as those deep in the cloud. This reduces the halos that appear when a small density error extends over a long sightline.

After two sweeps, the solver finds missing extinction in each body's local frame. Each octant proposes a smaller body centered on the squared positive residual, with widths estimated from its second moments. Candidates compete across the whole field. A child joins the fit only if its weight is positive after accounting for earlier additions. Children overlap freely across octants. Two more sweeps refit all amplitudes, then a common gain restores total extinction. **Detail** can add signed corrections separately. The 160³ reference stays available throughout.

For replay, use the wind coordinates above. On a bent body subtract `flare × u` from the crosswind offset and `pitch × u + bow × u² + cubic × u³` from the vertical offset before dividing by the radii. Multiply the kernel by `1 + gradient × u`. Here u is the normalized, shear-corrected along-wind offset. Original ribs default to zero pitch and cubic = −0.1 × bow. A child re-centers a shorter interval of the same cubic at the measured density lobe. Its exported coefficients include the local tangent and curvature. Ignore bend parameters in the plain Gaussian profile. The ZIP includes the budget, fitted bodies and reconstructed field.

Run `node scripts/anvil.js` from Atmos. These measurements use seed 1729, Towering cumulus, 30 minutes, 30% solar coupling, 12 m/s wind and no signed corrections.

| Fit | Bodies | Relative L² error, upper 30 rows | Relative L² error, full field | Extinction in clear voxels |
| --- | ---: | ---: | ---: | ---: |
| Gaussian | 545 | 51.1% | 54.2% | 11.5% |
| Hybrid, original | 614 | 50.6% | 54.2% | 11.4% |
| Hybrid, +50% | 921 | 47.1% | 48.1% | 4.3% |
| Hybrid, +100% | 1,228 | 44.0% | 45.3% | 4.3% |
| Hybrid, +200% | 1,842 | 42.0% | 43.1% | 4.2% |

The last column measures the share of fitted extinction where the reference is exactly zero. These results combine changes in support, weights and count. They describe one volume. Fine wisps and sharp boundaries remain smoother in the fit, and the errors do not measure frame rate or perceived lighting quality.
