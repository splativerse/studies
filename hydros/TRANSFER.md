# Hydros · Matter and energy across an interface

[Swell lab](https://splativerse.github.io/studies/hydros/dist/hydros.html) follows a volatile material through a gas column, a mixed liquid layer and a solid phase. The atmospheric gas and bed temperatures are imposed boundary conditions. Two clocks separate a thermal exposure in hours and the subsequent wave motion in seconds. Moving the wave slider replays a fixed thermal state.

[Engineering recommendations](#engineering-recommendations) cover viewing distance, fit quality, physical state, coupling priorities and Splativerse benchmarks.

## Three comparisons

1. Open [a passing wave group](https://splativerse.github.io/studies/hydros/dist/hydros.html#packet) and rewind to zero. Press Play. Individual crests pass through the moving envelope. Drag the plot probe to compare group speed, crest speed, significant height Hs and power. The chart scales each line to its own maximum. The section underneath is a central cut through the square. Thin deposits and the vertical scale are enlarged.
2. Compare [compact methane ice](https://splativerse.github.io/studies/hydros/dist/hydros.html#ice) with [15% trapped gas](https://splativerse.github.io/studies/hydros/dist/hydros.html#floes). Only porosity changes. Hold the seed fixed. Try **Freezing lake** with water. Raise stellar flux to explore melting and inspect the mass and heat ledgers. The **Liquid atlas** can sweep pressure against wind or trapped gas against exposure time, with a third axis unrolled as panels.
3. Try [Hybrid](https://splativerse.github.io/studies/hydros/dist/hydros.html#hybrid), then **Close up** and **Reset view**. Select **Gaussian fit** to hold the approximation at all distances. **Near optics** toggles extra shading on the source. The wave and thermal budgets always use the physical model. **Export fit** records the kernel rows and errors, **Save study** records the atmospheric and phase history and spectral cells. Open these JSON files to regenerate a case. **Export GLB** retains the 256-cell source.

## Results to reproduce

Run `npm run transfer` or read [the numerical results](examples/transfer.json). Use `npm run transfer -- --examples` to update them. Seed 1729, 160 source cells per edge.

| Case | Time (s) | Floating cover | Bed deposit | Outgoing power (W/m) | Height RMS at 1,024 kernels |
| --- | ---: | ---: | ---: | ---: | ---: |
| Shelf | 1 | 0 | 0 | 168.91 | 0.0713 m |
| Wind fetch | 12 | 0 | 0 | 101.00 | 0.0464 m |
| Freezing lake | 1 | 29.2% | 0 | 3.79 | 0.0141 m |
| Methane, compact | 1 | 0 | 9.33 cm | 8.14 | 0.0229 m |
| Methane, 15% gas | 1 | 20.8% | 0 | 0.19 | 0.0145 m |

The two methane examples are sensitivity tests. The assumed cover and damping laws strongly affect the predicted power. These values are uncalibrated.

## Engineering recommendations

Start with [Hybrid](https://splativerse.github.io/studies/hydros/dist/hydros.html#hybrid) at 1,024 kernels. Keep the seed, time, camera and lighting fixed while switching representations. Then play the same sequence and move the camera through the transition. A single still can hide a drifting reflection or a change in wave speed.

### Choose a representation by what the viewer can resolve

| View | Recommended approach | What to check |
| --- | --- | --- |
| Distant water | Use broad, crest-aligned Gaussian tangent planes. Spend more kernels where slope or curvature changes rapidly. Start at 384 for quiet patches. | Compare the crest silhouette and the travel of the wave envelope against the source. Check the horizon for gaps at grazing angles. |
| Approach | Blend decoded and source heights at the same world positions and time. Keep the ripple phase continuous as detail comes into view. | Track one crest and its reflection through a slow zoom in both directions. Check for a jump in brightness, doubled crests or flicker. |
| Near the interface | Keep displaced geometry for silhouettes, ice margins and contact queries. Use **Near optics** for fine ripples, filtered highlights and refraction. | Disable **Near optics** to isolate geometry. If the contour or contact point is wrong, refine the geometry. If the contour holds but highlights shimmer, inspect slope filtering. |

Hydros currently switches by camera distance divided by window width. The source is fully visible below 0.82, the fit above 1.68. Use these as starting points. For a world renderer, test the projected size of the local height error in pixels and the change in reflected direction. At a grazing angle a small height error can still shift a silhouette. Use different entry and exit thresholds if the viewer repeatedly crosses a boundary.

### Pick a budget from the error that matters

These [replay measurements](examples/transfer.json) use seed 1729. The numbers are root mean square height errors in centimetres. Each fit is decoded onto the same 64-cell mesh and compared with the 160-cell source.

| Case | 384 kernels | 1,024 kernels | 2,304 kernels |
| --- | ---: | ---: | ---: |
| Shelf at 1 s | 17.2 | 7.1 | 5.9 |
| Passing wave group at 18 s | 13.1 | 6.6 | 2.2 |
| Wind fetch at 12 s | 4.8 | 4.6 | 4.4 |

Try the larger budget on the passing group first. On the wind fetch, increasing the count sixfold improves height error by roughly 4 mm. Test a finer reconstruction grid and inspect slope error before investing more kernels there. In the transition, the displayed RMS values describe the full Gaussian fit. Assess the blended rendering separately.

### Keep physical state independent of the camera

Use the seed, material, forcing, thermal history and wave state to generate every representation at the same simulation time. **Save JSON** preserves the replay inputs. **Save study** adds the phase history, budgets and spectral cells. **Export fit** captures the approximation. Use the physical field for contact, mass transfer and energy calculations. A change to camera distance or kernel count should leave every physical balance unchanged.

For a future training set, pair source samples and fitted rows at matching times with the input recipe and units. Keep whole seeds and time sequences together when assigning training and evaluation splits. Hold out a material or forcing regime to measure generalization. Compare height, slope, motion and reflected appearance under unseen views and lighting.

### Prioritize the couplings that change the result

1. **Wind and waves.** In Wind fetch, sweep pressure and wind speed with gravity, liquid properties and fetch held fixed. Compare incoming wind power, storage and outgoing wave power. Turn the wind across the swell to check the directional response.
2. **Freezing and dissipation.** Sweep methane porosity on either side of neutral buoyancy. Track bed depth, cover, wave damping and latent heat. Next, compare the current single heating pass with repeated heat and wave updates over the same exposure. Check whether the predicted ice position or transmitted power changes as the time step shrinks.
3. **Precipitation and vapor.** Compare a saved event with **Remove event**. Check that added mass equals the delivered liquid plus solid and that evaporation increases the gas inventory by the amount lost below. For time-dependent forcing, test ending impact power at the event duration and returning vapor and heat to an evolving atmosphere. The current gas and bed temperatures remain prescribed.

### Benchmark a Splativerse implementation

Hydros decodes normalized Gaussian tangent heights onto a mesh. A direct Ray splat path would need to reproduce that surface and its normals. Test overlap at grazing angles before treating the exported rows as renderer inputs.

- Compare the source mesh, the current decoder and a direct splat prototype on the same camera path. Measure CPU generation and fitting, upload bytes, GPU drawing, memory, and median and 95th-percentile frame times. Include stationary shots and fast approaches. The current field benchmark omits rendering.
- Cache stable spatial terms and reuse buffers. Try updating distant patches less often while advancing wave phase continuously. Refresh rapidly changing areas around breaking crests and moving ice edges first.
- Check both speed and fidelity against the source. A reduction in triangle count can be offset by fitting or upload cost. Keep the source path available for reproducible comparisons.

## Material and heat

Dry gas is a binary mixture of nitrogen and a selected partner by mole. The initial pressure, temperature and vapor partial pressure give the ideal gas density. A 10 m closed headspace can receive vapor from the liquid and return it by condensation. The dry mass stays fixed. The volatile inventory is the mass of the mixed layer plus vapor plus any imported deposition. Salinity is represented by fixed material properties, with no separate dissolved salt budget.

The 480 thermal steps track enthalpy relative to liquid at the freezing point. Positive sensible enthalpy heats liquid. Between zero and minus the latent heat of fusion times condensed mass, the temperature stays at the phase boundary. Further cooling lowers the solid temperature. The initial solid fraction and starting temperature specify enthalpy, so an inconsistent initial mixture immediately equilibrates. Vapor carries a constant latent heat per kilogram. The gas and bed exchange heat with the layer. Absorbed stellar heating and approximate thermal radiation are separate. A 0.5 K equivalent step limiter flags extreme extrapolations. The water vapor curve is a liquid-water approximation and [NIST methane Antoine parameters](https://webbook.nist.gov/cgi/cbook.cgi?ID=C74828&Mask=2785&Plot=on&Type=ANTOINE&Units=CAL) are held at the nearest endpoint beyond their range. Near freezing the vapor pressure over actual ice can differ. No boiling solver, precipitation chemistry or pressure-dependent phase diagram is included. Oil and basalt have no phase law. Gas pressure and temperature are limited by the controls.

Solid bulk density = (1 − porosity) × compact density + porosity × gas density. Compare this with liquid density. The methane case assumes 492 kg/m³ compact ice and 450 kg/m³ liquid. The calculation gives a neutral porosity near 8.64%. See [methane density at 90 K, table 4](https://ntrs.nasa.gov/citations/19960016949) and [JPL on gas-bearing Titan lake ice](https://www.jpl.nasa.gov/news/cassini-suggests-icing-on-a-lake/). Dissolved gases and mixed hydrocarbons can change the threshold substantially. Freshwater ice uses about [917 kg/m³](https://www.publications.usace.army.mil/Portals/76/Publications/EngineerManuals/EM_1110-2-2610_FINAL_18Mar2025.pdf#page=430). Gas in pores is a buoyancy parameter. Its trapping and release are outside the volatile budget.

A buoyant solid's mixed-layer mass fraction sets a target patch coverage. Seeded Voronoi cells illustrate the floes. Their exact polygon areas do not drive the budget. Cover changes absorption, surface exchange, wind input and damping. A dense solid occupies bed volume and reduces effective depth. The solver retains a small positive depth for numerical continuation even if deposits fill a shallow bin.

## Energy transport

The model follows a single direction across 96 finite volumes in a basin of unit crest width. Twelve spectral bands share a seeded realization. Each band conserves absolute frequency across the shelf. A local dispersion solve gives wave number, intrinsic frequency and group velocity. The current is uniform and following. Across a change in intrinsic frequency, multiplying energy flux by the ratio of new to old intrinsic frequency transports wave action. The difference is reported as current work. Local Hs is four times the square root of summed height variance. The directional modulation of visible crests is prescribed.

The steady solve marches from inlet to outlet. The single wave group uses an upwind transport step with a Courant number at most 0.86, implicit linear sinks and a sine-squared power envelope. After four slowest crossing times past the pulse the model returns to its wind-only steady state. The exported ledger subtracts outgoing power, storage rate and losses from incoming swell, wind, current work and impact power.

Wind stress depends on gas density and the squared following wind speed relative to the current. The fraction coupled into each wave band is heuristic. Viscous energy decay uses 4νk². Bed friction increases in shallow water. Breaking removes excess above a depth or steepness limit. Ice damping increases with wave number. The [SWAN technical overview](https://swanmodel.sourceforge.io/online_doc/swantech/node14.html) motivates the source and sink categories. This compact model omits directional scattering, reflected waves and nonlinear spectral transfer. The breaking cap, ice and bed coefficients, temperature dependence of viscosity and wind efficiency are experimental.

A preliminary steady solve estimates area-mean heat from viscous loss, breaking and half the ice damping. The thermal exposure uses this constant source. Waves are recomputed in the resulting state. This is one feedback pass. The later transient wave group does not retroactively heat the reservoir. Energy and mass checks cover the stated control volumes, with external reservoirs and imposed forcing.

## Receiving precipitation

Use **Open** on a saved Atmos precipitation event. [Water](examples/rain.json) and [methane](examples/methaneRain.json) examples are included. A matching Swell lab preserves the selected world. Other views load a water or methane setup with the event's gravity and pressure when in range. An event replaces the previous deposit. Its liquid and solid mass and associated enthalpy enter once at the start. The wave experiment uses 20% of the event's mean impact power in the five shortest bands while the forcing is active in the recipe. This continuous forcing represents conditions during delivery. The event's total mass is never reapplied on each frame. **Remove event** gives the comparison case. Hydros does not require Atmos at runtime.

## Optical and geometric approximation

The Gaussian experiment distributes stable, off-grid centers using a low-discrepancy sequence. Each body is a tangent plane with an elliptical Gaussian footprint. Local slope orients the long axis along a crest. Curvature adjusts support and weight. The decoder accumulates weighted heights, foam and ice within 3.5 standard deviations, then divides by total weight at each location. Normalization preserves a plane. This is a height-field approximation inspired by [surface-oriented Gaussian splatting](https://arxiv.org/abs/2403.17888). The rows require this decoder.

At distances above 1.68 window widths the hybrid uses the 64-cell decoded mesh. Below 0.82 widths it uses the 160-cell source. The transition interpolates heights. Reported height and slope RMS compare the full fit with the source grid using bilinear interpolation and finite differences. The CPU still generates the source and fits each frame. The experiment reduces drawn triangles from 51,200 to 8,192 in the far view, with additional fitting cost. No end-to-end speedup or direct Ray compatibility is claimed.

Near shading distributes 32 wind-driven ripple modes in world space. The projected footprint shifts unresolved slope variance into a broader highlight, following [Bruneton, Neyret and Holzschuch](https://morpho.inrialpes.fr/Publications/2010/BNH10/article.pdf). A refracted ray samples illustrative bed color with depth attenuation. Ripples and bed shading are optical effects and do not appear in the mass budget or GLB geometry.
