# Cosmos field notes

## Populations and shape

The atlas distinguishes [star clusters](https://science.nasa.gov/universe/stars/star-clusters-inside-the-universes-stellar-collections/) from [galaxy groups and clusters](https://science.nasa.gov/universe/galaxies/) and from larger structures. Scale labels refer to the model frame. A splat may represent one luminous knot, part of a smooth density distribution, or a population of objects.

- Globular clusters sample a truncated Plummer sphere. The enclosed fraction is proportional to r³/(r²+a²)³ᐟ². A flattened version supplies the smooth elliptical example.
- Spiral arms use an idealized [logarithmic spiral](https://ned.ipac.caltech.edu/level5/STRUCTURE/spst.html). For winding coefficient k, the azimuth is k ln(r/r₀) plus phase and scatter. The pitch angle is arctan(1/k). Real pitch can vary along the arm. The bar is schematic. For the interacting pair the spiral defines the starting disk.
- [Galaxy groups and clusters](src/association.js) place three or five major galaxies and distribute companions around them. At Structure 1, the group has 34 members and the cluster has 320. Structure scales the total count. Thickness spreads satellites and diffuse gas. Changing the display budget preserves the member catalogue and total weights. If a shader test requests fewer stellar samples than galaxies, nearby cores merge around the brightest members, preserving total light, colour and spatial moments. A sum of compact and broad ellipsoids models old stellar light. Resolved disks add an exponential population and curved blue arm segments in local orbital planes. Faint blue gas has its own smoothing scale. Member counts, relative sizes, colours and luminosities are illustrative choices. There is no dynamical binding calculation or calibrated gas emissivity. Older group and cluster recipes render with this updated model.

## Tidal bridges and tails

In the [interacting pair](https://splativerse.github.io/studies/cosmos/dist/cosmos.html#pair), a single pass can pull stars far from one disk while leaving the other relatively compact. [Toomre and Toomre](https://www.giss.nasa.gov/pubs/abs/to03000u.html) demonstrated how tidal interactions produce bridges and tails. [JSPAM](https://www.sciencedirect.com/science/article/pii/S2213133716300208) is a more elaborate restricted many-body model for interacting galaxies. Our [solver](src/encounter.js) uses two moving Plummer potentials and massless tracers. The calculation scales linearly with the number of splats per step.

The primary has an effective mass of 1.35 × 10¹¹ solar masses and a nominal disk radius of 17.5 kpc. For companion mass ratio q, the radius scales as q⁰·³⁷ and relative light as q⁰·⁸. These are illustrative choices. Each disk starts with circular speeds in its own potential, its own orientation and a different distribution of stars. Tilts above 90° give the companion retrograde rotation for a nonzero impact parameter. At zero separation the relative orbit is radial and has no preferred spin direction.

We set time zero at closest approach, distance b. The speed control multiplies √(2G(M₁ + M₂) / √(b² + ε²)), with softening ε = 5 kpc. The mutual gravity slider scales the acceleration from the other galaxy, including the attraction between the two centers. It leaves the reference speed and each disk’s own attraction fixed. At zero coupling the centers follow straight lines. The control matches speed and distance at closest approach, so the centers generally start in different places.

Velocity Verlet advances the centers backward and forward from closest approach in 2 Myr steps. Tracers start at −144 Myr and advance through +192 Myr. Rewinding replays the seeded initial conditions. The two disks can overlap. Stars and clouds pass through one another without collisions. The model omits self-gravity among tracers, feedback on the centers, dynamical friction, shocks and new star formation. The experiment follows a passage and cannot predict the final merger.

The **Outer disk tracers** population begins between 0.66 and 1 nominal disk radius in the disk plane. The readout counts the fraction now farther than 1.25 nominal radii from each tracer’s original center in 3D. A tracer can still be bound after crossing that boundary. Compare **Grazing** and **Counter-rotating** with seed 1729, 8,000 splats and time +135 Myr. Changing only the tilt from 19° to 161° leaves the primary near 52% and moves the companion from about 66% to less than 1%. This sensitivity is specific to the experiment.

### Motion curves and Gaussian fields

The field export’s `passage` records masses, centers in kpc, epoch, separation and the two outer fractions. Each population alternates primary and companion, starting with the primary. Each `motion.controls[i]` holds four consecutive XYZ triples in the same normalized coordinates as `rows[i]`. The cubic Bézier handles are P₀ + Δt V₀/3 and P₃ − Δt V₃/3. To evaluate the segment, map the time from `motion.startMyr` through `motion.endMyr` to [0, 1]. Adjacent 12 Myr segments share position and velocity. The field stores the current segment only. Run the recipe at other epochs for a longer sequence. Covariance is a snapshot. The viewer turns elongated splats along each trajectory’s tangent relative to its parent center and modestly stretches distant material. That orientation is a rendering approximation.

Curves can also describe geometry. [NURBS Splatting](https://arxiv.org/abs/2606.31764) renders planar rational splines as Gaussian fields. [Curve-Aware Gaussian Splatting](https://arxiv.org/abs/2506.21401) reconstructs 3D Bézier curves from edge maps. For motion, [SplineGS](https://proceedings.iclr.cc/paper_files/paper/2025/hash/6a39cf3b666f8bdb2223f253981f3869-Abstract-Conference.html) learns shared NURBS trajectories and [GaussianSpline](https://arxiv.org/abs/2610.35224) learns adaptive per-Gaussian Bézier segments. Cosmos obtains its handles directly from the integrated velocities. These papers are research references. The browser runs its own solver without trained weights.

## Why the large-scale network looks cellular

The [cosmic web](https://www.esa.int/articles/about-us/directorates/science/planck/the-cosmic-microwave-background-and-the-distribution-of-matter-in-the-universe) emerged through gravitational growth. The [Voronoi foam analogy](https://iopscience.iop.org/article/10.1088/0004-637X/723/1/364) associates each cell interior with a void. At equal distance from two centers lies a plane. Three centers define a filament and four a node. The [generator](src/web.js) clips bisector polygons against the other sites, samples faces by area and unique edges by length, and excludes artificial box edges from the filaments. A common smooth deformation bends both views. The [Bézier Gaussian experiment](BEZIER.md) distributes weight along cubic sections of those shapes. A central slice reveals the walls. No physical surface tension is implied.

This is a topology experiment. Distances and frequencies are illustrative. It omits velocities, the matter power spectrum, survey selection, redshift and expansion. [Laniakea](https://github.com/manlius/laniakea), [Galaxy simulation](https://github.com/angeluriot/Galaxy_simulation) and [UnityNbodyCluster](https://github.com/ageller/UnityNbodyCluster) were reviewed as MIT-licensed references for observational flow fields and GPU particle dynamics. The atlas contains its own sampler and does not distribute those data or solvers.

See the [wavelength inspector](../atlas/README.md#wavelength-experiments) for the rest-frame templates and their limits.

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
| Outer disk tracers | Two independently oriented disks in a shared gravitational field | Compare the tidal response of each disk at the same time after closest approach. |

Flocculent examples break the arms into segments. Ring galaxies concentrate recent star formation in an annulus. Lenticulars lack the young arm field. Ellipticals use a smooth spheroid. A ring on this scale is a galactic structure spanning kiloparsecs. Individual circumstellar disks, belts and planetary rings sit far below this resolution. [Nebulae](https://splativerse.github.io/studies/nebulae/dist/nebulae.html) explores those scales separately.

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
