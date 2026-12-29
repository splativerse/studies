# Cosmos field notes

## Populations and shape

The atlas distinguishes [star clusters](https://science.nasa.gov/universe/stars/star-clusters-inside-the-universes-stellar-collections/) from [galaxy groups and clusters](https://science.nasa.gov/universe/galaxies/) and from larger structures. Scale labels refer to the model frame. A splat may represent one luminous knot, part of a smooth density distribution, or a population of objects.

- Globular clusters sample a truncated Plummer sphere. The enclosed fraction is proportional to r³/(r²+a²)³ᐟ². A flattened version supplies the smooth elliptical example.
- Spiral arms use an idealized [logarithmic spiral](https://ned.ipac.caltech.edu/level5/STRUCTURE/spst.html). For winding coefficient k, the azimuth is k ln(r/r₀) plus phase and scatter. The pitch angle is arctan(1/k). Real pitch can vary along the arm. The bar and encounter tails are schematic.
- Galaxy groups and clusters combine compact members with an extended component. Compare the apparent size of a cluster with its scale bar. Brightness represents relative sampling weights.

## Why the large-scale network looks cellular

The [cosmic web](https://www.esa.int/articles/about-us/directorates/science/planck/the-cosmic-microwave-background-and-the-distribution-of-matter-in-the-universe) emerged through gravitational growth. The [Voronoi foam analogy](https://iopscience.iop.org/article/10.1088/0004-637X/723/1/364) associates each cell interior with a void. At equal distance from two centers lies a plane. Three centers define a filament and four a node. The [generator](src/model.js) projects random positions to these features and broadens them using anisotropic Gaussians. A central slice reveals the walls. No physical surface tension is implied.

This is a topology experiment. Distances and frequencies are illustrative. It omits velocities, the matter power spectrum, survey selection, redshift and expansion. [Laniakea](https://github.com/manlius/laniakea), [Galaxy simulation](https://github.com/angeluriot/Galaxy_simulation) and [UnityNbodyCluster](https://github.com/ageller/UnityNbodyCluster) were reviewed as MIT-licensed references for observational flow fields and GPU particle dynamics. The atlas contains its own sampler and does not distribute those data or solvers.
