# Atlas rendering and exchange

All four space atlases support ordinary Gaussian ellipsoids and Gaussian density distributed along cubic Bézier curves. The individual studies run offline. Each build embeds the shared renderer.

## Curves and ellipsoids

Start with the [protoplanetary disk](https://splativerse.github.io/studies/nebulae/dist/nebulae.html#disk). Choose **Trace** to reveal a sample of the centerlines, then **Ellipsoid** to compare the original parent shapes. **Bézier** hides the guides. Keep the seed fixed and change **Curve share**. At 72%, a disk source of weight W contributes 0.72 W along its arc and 0.28 W to a compact Gaussian on that arc. The central star keeps its original rows. Positive **Weight gradient** favors the end nearer the knot.

| Study | What the curves follow | What can stay compact |
| --- | --- | --- |
| [Orbis](https://splativerse.github.io/studies/orbis/dist/orbis.html#splats) | Surface patches, gas bands and orbiting debris inside the calculated fluid limit | Surface grains and debris clumps |
| [Astra](https://splativerse.github.io/studies/astra/dist/astra.html#splats) | Photospheric patches, wind streams and dipole guides | Bright patches and knots within streams |
| [Nebulae](https://splativerse.github.io/studies/nebulae/dist/nebulae.html#nursery) | Orbital arcs, shell tangents, gas filaments and dust | Embedded lights, knots and most Oort populations |
| [Cosmos](https://splativerse.github.io/studies/cosmos/dist/cosmos.html#web) | Galaxy components, filaments and walls | Stellar tracers, clusters and knots |

The [path generator](paths.js) fits local circular arcs for disks and rings. At unit bend, each arc passes through its parent center and follows a fixed radius about the local axis. The debris belt uses its offset center. The angular half-span is capped at 0.82 radians. A larger bend exaggerates the curvature. These are spatial supports at a single instant. The Oort reservoir illustrates a distribution of inclinations without calculating individual orbits.

The [coupling and integration specification](../cosmos/BEZIER.md) applies to all four atlases. **By structure** chooses among compact knots, diffuse sheaths and independent assignment. **Independent** gives whole sources to one representation or the other. The weights are conserved in either case. Relighting uses the parent’s incident flux and optical depth across its entire path. A long curve crossing a shadow can therefore miss a lighting change. The Nebulae observer integrates the expanded mixture when its panel is visible.

Orbis and Astra keep their procedural portraits and cutaways. The separate 3D field samples exterior material. In these exports, the first `surfaceRows` parents are surface tracers. Subsequent rows represent ring material or outflow and magnetic guides. `bodyRadius` uses scene coordinates. **Opaque body** hides rear surface samples and clips distant material whose centers project inside the disk. This approximation can leak at the limb. Both exports retain all sides. Orbis uses the selected world’s radius as its length unit. Astra uses kilometres. Activity, stellar color, rotation and wind speed shape an illustrative outflow. The dipole guides are a visual aid. The field does not calculate magnetohydrodynamics.

## Relighting a field

**Save study** stores a small recipe for the browser. **Relightable field** writes a separate JSON document for a renderer. The `gaussian-field` version 1 document carries the generator settings, length conversion, light list, broad shadow lobes, row schema, component names and full unlit mixture. This is an experimental interchange format.

Coordinates are right-handed, Y up. Two scene units span the nominal diameter. Multiply a position by `coordinates.unitsPerCoordinate` to get physical coordinates in `lengthUnit`. Covariance and integrated extinction weight scale with the square of that factor. For uncalibrated stellar maps the weights describe relative brightness. Changing the units of distance in an inverse-square calculation also requires rescaling the relative power by the square of that factor.

| Row offsets | Contents |
| --- | --- |
| 0–2 | Center x, y, z |
| 3–8 | Symmetric covariance xx, xy, xz, yy, yz, zz in scene units squared |
| 9 | Integrated relative weight W |
| 10–12 | Intrinsic linear RGB response |
| 13 | Component index. 0 medium, 1 luminous tracer, 2 embedded source, 3 extinction |
| 14–17 | Unobscured incident flux from each of up to four emitters |
| 18–21 | Optical depth to each emitter at unit obscuration |

These first ten values follow the layout of the [Atmos Gaussian rows](../atmos/STUDY.md). The new values use local scene units. For volume density N(x; μ, C) normalized to integrate to one, the weighted field is Σ Wᵢ Nᵢ. Emissive rows give the visible stellar core and halo. Each light records its position, color, relative power, softening radius and the first row and number of rows of its visible representation. Include its power once when lighting other components.

[The lighting pass](field.js) caches for emitter j at distance d

```text
Fⱼ = powerⱼ / (4π (d² + radiusⱼ²))
τⱼ = ∫ from star to splat Σ Wₗ Nₗ(x) ds
RGB = intrinsic × (0.085 + Σ colorⱼ × Fⱼ × powerControl × exp(−opacityControl × τⱼ))
```

The ambient term applies to a medium with embedded sources. With no sources the response is intrinsic. The solo control starts at one and zero means all stars. The light list and row data retain every star regardless of selection. Power, solo and obscuration changes reuse both caches. Moving a light requires recomputing F and τ. For each isotropic shadow lobe the perpendicular Gaussian factor multiplies a difference of error functions evaluated at the two segment endpoints. The approximation truncates distant tails. The parent mixture is a coarse shadow model of finer detail.

## Real-time projection

[The vertex shader](gaussian.js) projects C into the two orthonormal camera axes U. The footprint has covariance B = U C Uᵀ plus an antialiasing variance of 0.38 square pixels. A two-dimensional Cholesky factor maps a quad to the ellipse. Each fragment contributes W exp(−r²/2) / (2π √det B) times linear color, truncated at 3.3 standard deviations. Contributions add in a half-float buffer where available. The lower precision fallback can clip highlights. The final pass compresses brightness. View slices keep centers within a chosen depth of the camera plane through the origin.

The implementation uses WebGL 2 instancing. Projection references include the [Gaussian splatting paper](https://repo-sam.inria.fr/fungraph/3d-gaussian-splatting/) and the MIT-licensed [GaussianSplats3D](https://github.com/mkkellogg/GaussianSplats3D) implementation. These atlases use their own shaders. In browsers reporting software WebGL the [CPU rasterizer](software.js) evaluates the same projected covariance by scanline during motion. It limits height to 270 pixels, keeps all splats and restores full detail when stationary. Without WebGL, CPU rendering handles both views.

**Benchmark** rotates the active field and reports median and 95th-percentile frame intervals following warmup. The separate build measurement covers procedural generation and light preparation. The benchmark includes the browser’s frame scheduling. Inspect the reported renderer, resolution and budget before comparing runs. The small reference gallery builds progressively with a fixed seed and 2,000 samples per class.

## Static 3DGS PLY

[The exporter](export.js) writes the binary little-endian degree-zero 3D Gaussian splat format. Its axisymmetric kernels have C = vI + kuuᵀ. The exporter recovers the long axis, writes a scalar-first quaternion and three log standard deviations, and converts linear color to the DC spherical harmonic coefficient. Opacity uses a view-independent characteristic projected area. This is a lossy representation of a relightable volume. Camera slice and display overlays do not crop the exported population.

The JSON field retains the information needed to try other compositing and shadow methods. Neither export estimates radiometric units from photographs.

## Mini-Neptune reference run

Orbis and Astra include the first 10 million years from [MiniNeptuneEvap](https://github.com/VirtualPlanetaryLaboratory/vplanet/tree/v2.6.3/examples/MiniNeptuneEvap) by Rory Barnes and Diego McDonald. [VPLanet](https://github.com/VirtualPlanetaryLaboratory/vplanet/blob/v2.6.3/LICENSE) is MIT-licensed. The pages embed numerical output from its Dynamic example. The simulator runs separately.

The star starts at 1 Myr with one solar mass. At 0.1 AU a two-Earth-mass planet begins with 0.06 Earth masses of hydrogen. VPLanet evolves stellar luminosity and atmospheric escape together. The graph shows incident X-ray and extreme ultraviolet flux and hydrogen mass, each divided by its own initial value. Read the absolute values under the slider. The model caps the initial radius at the Roche limit. This example describes one highly irradiated planet. It does not establish a universal survival time.

To regenerate the table, build the command-line version of VPLanet v2.6.3 and run it in a fresh copy of its example directory. Replace the two paths below. Run the last command from the studies checkout.

```sh
example=/path/to/vplanet/examples/MiniNeptuneEvap/Dynamic
(cd "$example" && /path/to/vplanet/bin/vplanet vpl.in)
node atlas/sample-vplanet.mjs "$example" > atlas/escape.json
```

[The sampler](sample-vplanet.mjs) joins the first 101 stellar and planetary outputs at equal times, spaced 0.1 Myr apart. The first reported zero envelope mass falls at 6.4 Myr elapsed, when the star is 7.4 Myr old. **Export reference run** includes all samples, their units and the selected row. The reference run is independent of the seeded models and their saved controls.

## Why the splats have different sizes

A uniform point budget makes isolated strokes visible where the field should look continuous. [EWA splatting](https://vcg.seas.harvard.edu/files/pfister/files/ewasplatting.pdf) motivates projecting an anisotropic footprint and combining it with a pixel filter. [Mip-Splatting](https://arxiv.org/abs/2311.16493) distinguishes smoothing in three dimensions from filtering on screen. [Volumetric Gaussian rendering](https://arcanous98.github.io/projectPages/gaussianVolumes.html) treats emission and extinction as physical quantities along rays. The studies borrow these ideas. They have no training views and make no claim to reproduce any of those solvers.

The [bandwidth pass](bandwidth.js) operates on Nebulae and the larger structures in Cosmos. It preserves sample centers and local tangents. Three overlapping width ranges represent a smooth component, filaments and knots. Crowded regions can support finer detail. Sparsely sampled ones use broader support. A seeded draw assigns each component. **Fine structure** adjusts their relative integrated weight. The pass restores the total weight of each spatial bin, excluding embedded emitters. Bin transitions, shifting highlights and approximate shadow lobes can still be visible. A projection filter with fixed pixel variance reduces aliasing at small sizes.

Individual galaxies instead choose widths by population. The **Detail** budget controls the number of samples, while the fine structure control changes projected texture through the kernel widths and compact stellar contributions. The point-like examples of open and globular clusters retain the dedicated stellar sampler.

### Optional field data

- Dark nebulae add a separate `background` with rows in the same schema. This camera-facing emitting field spans three foreground diameters. Its cached projection is attenuated by the foreground. Only the dust rotates. The separate illumination layer is absent from PLY.
- Galaxy fields have named `populations` with zero-based row offsets and counts. Type 3 records absorbing dust. In the full galaxy view the renderer accumulates dust column separately, then attenuates each color by (1 − exp(−τ)) / τ, the mixed-slab approximation. Relative extinction coefficients are 0.55, 1 and 1.6 from red to blue. A standard PLY approximates these rows with dark color. Isolating a population changes the view. The exported field retains them all.
- The flat array `nativeShapes` uses five numbers per galaxy row. They are unfiltered transverse standard deviation, three components of a unit axis and the long-to-short axis ratio. They let the [stellar sampler](../cosmos/src/stars.js) resolve a parent independently of the footprint used for display.

## Wavelength experiments

Astra, Cosmos and Nebulae share a 300–2,500 nm rest-frame inspector. Higher photon energy is to the right. The horizontal scale is linear in wavelength. The vertical scale is the square root of the signal relative to its maximum on the plotted interval. **Spectrum** exports all 2,201 linear samples at 1 nm spacing. The monochrome control is a monochromatic evaluation in the illuminated view. UV and infrared are displayed using brightness. Camera exposure, diagram overlays and the display tone curve still apply.

Astra divides the thermal power per logarithmic interval by wavelength in nm. The result is a fraction of photospheric power per nm. Stars resolved inside Cosmos export the selected dwarf’s peak-normalized Planck continuum. The **Relightable field** keeps its original materials and the selected wavelength in settings. PLY can bake a monochrome view.

For Cosmos and Nebulae the [template model](spectral.js) sums parent weight times an illustrative spectral shape, before internal lighting and attenuation. It uses the entire selected population independently of slice and camera. The chart of a dark foreground or isolated dust layer describes extinction. The signal has no absolute calibration.

- Stellar templates use [Planck continua](https://openstax.org/books/astronomy/pages/5-summary) at 4,000, 5,772, 11,000 and 32,000 K, normalized to their peak inside the interval. Class, population and assigned tint select a template. The cosmic web represents light from tracer populations.
- Gas templates use selected [hydrogen transitions](https://www.naoj.hawaii.edu/Observing/Resources/lines/hi.html) and [nebular emission](https://ned.ipac.caltech.edu/level5/March02/Stasinska/Stasinska1.html), including the [O III] doublet. Line weights and a 3 nm standard deviation are illustrative. The model does not solve ionization, radiative equilibrium or velocity broadening.
- Reflection uses a short-wavelength scattering preference. The [CCM89 law](https://dust-extinction.readthedocs.io/en/v1.5/_modules/dust_extinction/parameter_averages.html) with Rᵥ = 3.1 scales dust extinction. An approximate [free-free continuum](https://www.cv.nrao.edu/~sransom/web/Ch4.html) illustrates a hot intracluster plasma. The near-infrared view omits cold dust thermal emission. No cosmological redshift, telescope throughput, calibrated photometry or observer sensitivity is included.
