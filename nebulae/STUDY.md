# Nebulae field notes

## What changes with scale?

| Family | Examples | Experiment |
| --- | --- | --- |
| Orbital debris | Rings, debris belts, protoplanetary disks | Turn the disk edge-on. Several narrow rings can resemble a continuous sheet. |
| Icy reservoir | Oort cloud | Inspect the large radial range and the flatter inner component. |
| Interstellar gas and dust | Cirrus, dark nebulae, molecular complexes | Slice through the field to separate overlapping structures. |
| Illumination | Reflection nebulae, H II regions, stellar nurseries | Compare column weight and light from one embedded star. |
| Ejecta | Planetary nebulae, supernova remnants | Rotate a bipolar envelope and a corrugated shock front to compare limb brightening. |

Scales are illustrative diameters in kilometres, astronomical units or parsecs. A [planet-forming disk](https://science.nasa.gov/svs/how-planets-are-born/) contains gas and solids. Mature debris belts contain fragments replenished by collisions. The [Oort cloud](https://science.nasa.gov/solar-system/oort-cloud/facts/) is an inferred population. Each marker can represent many objects. The simulation does not integrate their orbits.

## Density and light

The [generator](src/model.js) places elongated kernels along curves or shell tangents. Larger, softer components carry the diffuse background. Smaller ones cluster around concentrations along each strand. The hierarchy is motivated by [turbulence and star formation](https://arxiv.org/abs/astro-ph/0603357). It does not solve self-gravity, compressible flow or magnetic fields.

In the nursery four emitting stars illuminate the same cloud. A mixture of 56 wider Gaussians, centered on the parent concentrations, approximates extinction. For each star and each gas splat the browser computes the segment integral through that mixture. The resulting optical depths can be reused while changing power, obscuration, exposure or viewing direction. Compare with [Atmos](../atmos/STUDY.md), where the starting point is a sampled extinction field. Here the Gaussian mixture itself is the procedural source.

The [field packet](../atlas/README.md) provides numerical inputs for independent renderer experiments. The light response is a single-scattering proxy. [Different nebulae](https://science.nasa.gov/universe/stories/quick-reads/decoding-nebulae/) can absorb, reflect or emit. The dark-cloud example attenuates a background screen. Other views omit attenuation between the scattering site and camera. Colors represent qualitative differences in material or illumination. The study cannot predict spectral lines, actual star formation rates or calibrated surface brightness.

## Structure across scales

The [Gaussian bandwidth pass](../atlas/README.md#why-the-splats-have-different-sizes) adjusts widths and aspect ratios using local sample counts and the overall budget. The **Fine structure** control moves weight between scales. At fixed seed, inspect the outlines and compare a low value with a high one. The kernel centers remain fixed. Extinction from embedded sources still uses the coarser parent mixture.

The [dark nebula](https://splativerse.github.io/studies/nebulae/dist/nebulae.html#dark) is 6 pc across. It attenuates light from an independent 18 pc background of 520 emitting lobes and 360 stellar tracers. The renderer projects that field once into a camera-facing image and varies transmission by foreground column and color. Its brightness can be changed without rebuilding the field. Relative size does not determine either cloud’s mass. The two layers do not model a connected three-dimensional gas distribution. The field JSON preserves both sets of Gaussians. PLY contains the foreground only.
