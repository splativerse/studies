# Astra field notes

## Reading the atlas

The [O B A F G K M sequence](https://science.nasa.gov/exoplanets/stars/) orders spectra from hot to cool. The [Hertzsprung–Russell diagram](https://www.chandra.cfa.harvard.edu/edu/formal/variable_stars/bg_info.html) puts luminosity on the vertical axis and decreases temperature to the right. The luminosity class distinguishes main sequence V, giants III and supergiants I. A compact white dwarf can be hot yet faint because of its small radiating area. A brown dwarf is substellar.

The main-sequence grid samples effective temperature, radius and mass from [Eric Mamajek’s dwarf sequence, version 2022.04.16](https://www.pas.rochester.edu/~emamajek/EEM_dwarf_UBVIJHK_colors_Teff.txt), based in part on [Pecaut & Mamajek 2013](https://doi.org/10.1088/0067-0049/208/1/9). The Sun has its own reference point. Other comparison stars use illustrative parameters. They are independent samples rather than an evolutionary track.

## Radiation

The [model](src/model.js) computes bolometric luminosity in solar units as R²(T/5772 K)⁴ for R in solar radii. Flux at distance d in AU is 1361 L/d² W/m². Uniform redistribution over a sphere gives T_eq = [F(1−A)/(4σ)]¼ for Bond albedo A. The display flags orbits inside a star. It ignores atmospheric and internal heating, orbital stability and tides.

The full spectrum increases in photon energy from left to right, from 10⁻⁸ through 10⁸ eV. The [thermal component](src/activity.js) uses [Planck’s law](https://openstax.org/books/astronomy/pages/5-summary). The fraction of thermal power per natural logarithmic interval of energy is 15 x⁴ / (π⁴ expm1(x)), where x = E/(kT). Its integral over ln E is one. Its maximum lies near 3.921 kT. The wavelength peak in the saved star properties follows Wien’s law per unit wavelength, a different convention.

Coronal emission uses a broad illustrative component centered on 650 eV and the radio component peaks at 0.00004 eV. A flare adds a hard X-ray component, a radio burst and a faint gamma component. All are Gaussians in ln E. The [activity of cool stars](https://hea-www.harvard.edu/~jdrake/papers/Wright_etal_2018_mnras_479.pdf) and [stellar flares](https://link.springer.com/article/10.1007/s41116-024-00039-4) motivate the comparison. Amplitudes are hypotheses. The graph omits absorption lines, interstellar absorption and instrument sensitivity. Extra emission is reported relative to the thermal output and does not feed into the orbit calculation.

## Interior, outflow and magnetism

The [solar interior](https://science.nasa.gov/sun/facts/) anchors the diagram. Below 0.35 solar masses the dwarf scenario uses [convection throughout](https://science.nasa.gov/missions/hubble/red-dwarf-dynamo-raises-puzzle-over-interiors-of-lowest-mass-stars/). Above 1.3 solar masses it uses a convective core and radiative envelope. These are approximate boundaries. In a fully convective star the inner color marks the principal fusion region. [Giant and remnant stages](https://science.nasa.gov/universe/stars/types/) show one possible structure each. Small cores and shell-burning regions are enlarged for legibility. The model does not evolve nuclear abundances.

For mass-loss rate Ṁ and a steady [stellar wind](https://www.cambridge.org/core/books/abs/introduction-to-stellar-winds/observations-of-stellar-winds/4C50C421C98B5DF4A5FFFE4415066F74) of speed v, density is Ṁ / (4πr²v) and kinetic power is ½Ṁv². The readout evaluates density at ten reference stellar radii. Compare wind power with the bolometric power before interpreting unusual slider combinations. Wind direction curves according to the ratio of flow time to rotation period. Streaks show a projected pattern with arbitrary brightness. The dipole overlay uses field strength for visibility and tilt for orientation. Its ideal field magnitude at ten radii is one thousandth of the surface value at the same latitude. An open wind field can decay differently. The controls do not solve a magnetized fluid or couple coronal heating to field strength.

## Red supergiant variability

[Betelgeuse](https://science.nasa.gov/universe/what-is-betelgeuse-inside-the-strange-volatile-star/) motivates the large convection cells, irregular limb and single [dust event](https://www.eso.org/public/news/eso2109/). A 400-day cycle varies radius and temperature with a phase offset. Intrinsic luminosity scales as R²T⁴. The viewed curve multiplies this by 0.42 + 0.58 C exp(−τ), with C a cooling factor lowest on day 395 and optical depth peaking on day 460. The covering fraction is fixed for the curve. A seeded mask shapes the illustration. This is an illustrative cycle, independent of the thermal reference used for orbit calculations. The spectrum follows the pulsating temperature before foreground extinction. The spots and wind texture affect the illustration only.

[Space3D](https://github.com/andreariba/space3D) and [blackbody](https://github.com/hatoo/blackbody) were reviewed as MIT-licensed color and visualization references. Astra implements its own continuum and disc shader in JavaScript.

## A young star over time

The visible continuum alone does not specify the X-ray and extreme ultraviolet output of a young star. [Follow the changing irradiation of a mini-Neptune](https://splativerse.github.io/studies/astra/dist/astra.html#vplanet) in a fixed VPLanet experiment. The star and planet share a clock. See the [input conditions and sampling method](../atlas/README.md#mini-neptune-reference-run).
