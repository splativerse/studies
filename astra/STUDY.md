# Astra field notes

## Reading the atlas

The [O B A F G K M sequence](https://science.nasa.gov/exoplanets/stars/) orders spectra from hot to cool. The [Hertzsprung–Russell diagram](https://www.chandra.cfa.harvard.edu/edu/formal/variable_stars/bg_info.html) puts luminosity on the vertical axis and decreases temperature to the right. The luminosity class distinguishes main sequence V, giants III and supergiants I. A compact white dwarf can be hot yet faint because of its small radiating area. A brown dwarf is substellar.

The main-sequence grid samples effective temperature, radius and mass from [Eric Mamajek’s dwarf sequence, version 2022.04.16](https://www.pas.rochester.edu/~emamajek/EEM_dwarf_UBVIJHK_colors_Teff.txt), based in part on [Pecaut & Mamajek 2013](https://doi.org/10.1088/0067-0049/208/1/9). The Sun has its own reference point. Other comparison stars use illustrative parameters. They are independent samples rather than an evolutionary track.

## Radiation

The [model](src/model.js) computes bolometric luminosity in solar units as R²(T/5772 K)⁴ for R in solar radii. Flux at distance d in AU is 1361 L/d² W/m². Uniform redistribution over a sphere gives T_eq = [F(1−A)/(4σ)]¼ for Bond albedo A. The display flags orbits inside a star. It ignores atmospheric and internal heating, orbital stability and tides.

[Planck’s law and Wien’s relation](https://openstax.org/books/astronomy/pages/5-summary) supply the relative continuum and its peak per unit wavelength. The Sun and the selection each normalize to one. Compare where they peak, then read the separate bolometric flux. The disc maps three wavelengths to RGB relative to a solar white point, with a heuristic limb gradient and seeded brightness variations. Spot controls do not change the luminosity. Neither the palette nor the texture is a spectroscopic measurement.

[Space3D](https://github.com/andreariba/space3D) and [blackbody](https://github.com/hatoo/blackbody) were reviewed as MIT-licensed color and visualization references. Astra implements its own continuum and disc shader in JavaScript.

## A young star over time

The visible continuum alone does not specify the X-ray and extreme ultraviolet output of a young star. [Follow the changing irradiation of a mini-Neptune](https://splativerse.github.io/studies/astra/dist/astra.html#vplanet) in a fixed VPLanet experiment. The star and planet share a clock. See the [input conditions and sampling method](../atlas/README.md#mini-neptune-reference-run).
