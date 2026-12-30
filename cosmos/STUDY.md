# Cosmos field notes

## Populations and shape

The atlas distinguishes [star clusters](https://science.nasa.gov/universe/stars/star-clusters-inside-the-universes-stellar-collections/) from [galaxy groups and clusters](https://science.nasa.gov/universe/galaxies/) and from larger structures. Scale labels refer to the model frame. A splat may represent one luminous knot, part of a smooth density distribution, or a population of objects.

- Globular clusters sample a truncated Plummer sphere. The enclosed fraction is proportional to r³/(r²+a²)³ᐟ². A flattened version supplies the smooth elliptical example.
- Spiral arms use an idealized [logarithmic spiral](https://ned.ipac.caltech.edu/level5/STRUCTURE/spst.html). For winding coefficient k, the azimuth is k ln(r/r₀) plus phase and scatter. The pitch angle is arctan(1/k). Real pitch can vary along the arm. The bar and encounter tails are schematic.
- Galaxy groups and clusters combine compact members with an extended component. Compare the apparent size of a cluster with its scale bar. Brightness represents relative sampling weights.

## Why the large-scale network looks cellular

The [cosmic web](https://www.esa.int/articles/about-us/directorates/science/planck/the-cosmic-microwave-background-and-the-distribution-of-matter-in-the-universe) emerged through gravitational growth. The [Voronoi foam analogy](https://iopscience.iop.org/article/10.1088/0004-637X/723/1/364) associates each cell interior with a void. At equal distance from two centers lies a plane. Three centers define a filament and four a node. The [generator](src/model.js) projects random positions to these features and broadens them using anisotropic Gaussians. A central slice reveals the walls. No physical surface tension is implied.

This is a topology experiment. Distances and frequencies are illustrative. It omits velocities, the matter power spectrum, survey selection, redshift and expansion. [Laniakea](https://github.com/manlius/laniakea), [Galaxy simulation](https://github.com/angeluriot/Galaxy_simulation) and [UnityNbodyCluster](https://github.com/ageller/UnityNbodyCluster) were reviewed as MIT-licensed references for observational flow fields and GPU particle dynamics. The atlas contains its own sampler and does not distribute those data or solvers.

## Galaxy anatomy

[Webb’s nearby spirals](https://science.nasa.gov/missions/webb/nasas-webb-depicts-staggering-structure-in-19-nearby-spiral-galaxies/) separate starlight from filaments of dust and regions of recent star formation. [Luminosity profiles](https://ned.ipac.caltech.edu/level5/STRUCTURE/ludi.html) and [edge-on dust distributions](https://academic.oup.com/mnras/article/515/4/5698/6652508) motivate the geometries below. The [generator](src/galaxy.js) uses independent seeded populations and approximate length scales. Its color palette combines several ideas from different wavelength bands. It does not reproduce an instrument passband.

| Component | Geometric model | What to inspect |
| --- | --- | --- |
| Nucleus and bulge | Compact center plus a flattened, truncated Plummer distribution | Change bulge light without moving the disk. |
| Thin and thick disks | Exponential surface density sampled with the radial area factor, Gaussian height | Compare thickness and warp edge-on. |
| Bar and arms | Elongated bar, logarithmic ridges, correlated disturbances and side branches | Vary winding and arm count. The pitch label gives the unperturbed value. |
| Clouds, gas and dust | Wider filaments, dense knots and offset dust concentrations | Isolate the absorbing lanes and compare with the full projected galaxy. |
| H II regions and open clusters | Related groups near sites of recent star formation | Compare ionized knots with dispersed young stars. |
| Stellar halo and globular clusters | Diffuse extended component plus compact tracers | This halo represents stars. It does not describe dark matter. |
| Tidal tails | Two bent streams from offset, tilted disks | The geometry suggests an encounter. The two galaxies have no computed orbit. |

Flocculent examples break the arms into segments. Ring galaxies concentrate recent star formation in an annulus. Lenticulars lack the young arm field. Ellipticals use a smooth spheroid. A ring on this scale is a galactic structure spanning kiloparsecs. Individual circumstellar disks, belts and planetary rings sit far below this resolution. [Nebulae](../nebulae/) explores those scales separately.

[Stellar Drift](https://github.com/Nightingale676/stellar-drift) is an MIT-licensed reference for separating populations and perturbing arms. The [SpaceEngine deep-sky manual](https://spaceengine.org/manual/making-addons/creating-a-dso/) describes emission and absorption sprites and spatial levels of detail in an earlier release. Its [procedural star notes](https://spaceengine.org/news/blog100201/) discuss the appearance of stars as the observer approaches. Cosmos uses its own Gaussian mixture and deterministic subdivision. No engine assets or code are required.

## Resolving a stellar population

Each population has a repeatable random stream. A parent is identified within a recipe by its population and local row number. The inspector offers the first 32 rows of each supported population. It uses the native widths, leaving out the budget-dependent filter. Gas and dust have no direct stellar children.

The symmetric matrix L describes a Gaussian with covariance LLᵀ. An eight-way [split](src/stars.js) gives equal weight to the offsets Ls √(3/4), where the three entries of s independently take values −1 or 1. Each child uses L/2. The spread of centers accounts for three quarters of the parent covariance, and the children supply the rest. This preserves the first two moments. Higher moments can change, so a renderer should test transitions before replacing a parent.

Three levels give 512 possible leaf kernels per parent. Each view samples 256 representative dwarfs across the visible descendants. Moving down one branch retains its previously sampled stars and reveals more. Each star has a stable address and a position in parsecs relative to the galaxy center. The [dwarf sequence](../atlas/dwarfs.js) uses the same [reference data as Astra](../astra/STUDY.md). The draw favors cooler stars and excludes short-lived massive dwarfs from the older populations. This is a sampling convention. It cannot infer a physical initial mass function, absolute stellar counts or a history of star formation. The relative light of the parent and the physical luminosities of these examples are separate quantities. Keep the complete recipe and generator revision with a sample.

## Paired fields and learning

[Terrain Diffusion](https://arxiv.org/abs/2512.08309) motivates conditioning small-scale detail on a larger field. Research on [conditional 3D cosmic density fields](https://arxiv.org/abs/2502.17087) and [point-cloud models of galaxy surveys](https://arxiv.org/abs/2311.17141) concerns different scales and targets. A galaxy contains several overlapping, volumetric populations. A single projected image loses depth, intrinsic emissivity and dust column.

The [offline exporter](pairs.mjs) starts with one fine field. [Moment matching](src/coarsen.js) groups the kernels by population and the cell containing each center, with 32 cells across the nominal diameter and then 8. Cells extend beyond the nominal frame to retain outliers. In each group the parent mean is the weighted center. Its covariance is the weighted average of each child covariance plus the covariance of child centers. Linear color is weight-averaged. This preserves integrated linear RGB before attenuation. Saturation, occlusion, substructure and apparent brightness can differ after rendering.

The JSON holds the full `fine` field and two reductions. `middle.parentOf[i]` selects the middle parent of fine row i. `coarse.parentOf[j]` selects the coarse parent of middle row j. All levels use the fine coordinate frame and schema. Reduced covariances can be triaxial. The static PLY exporter expects the original axisymmetric generators. Use the full covariance arrays for a learning experiment.

A useful first experiment would predict child positions, covariance and weight conditioned on a parent neighborhood and population. Hold out whole seeds, keeping all crops, camera views and siblings of each galaxy on the same side of the split. Check recovered moments, radial light profiles, edge-on scale heights, dust attenuation and agreement between projections at several angles. Training on these examples alone measures how well a model learns this generator. Separate observations or simulation data would be needed to evaluate real galaxies. No neural model is trained here.
