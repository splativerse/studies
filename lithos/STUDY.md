# How much of a rock comes from its birthplace?

Start with the same water ice, seed and initial shape. Place it in a hydrocarbon channel on Titan or in a volatile-rich setting on Pluto. In Lithos, one gets rounder as it tumbles, while the other gains surface area as pits open.

## First comparison

The table reports mean sphericity over seeds 7, 199 and 1729. Each sample is 450 mm across its longest bounding-box dimension. The runs use each environment's suggested composition and formation, with the same controls for all other inputs. Reproduce the full 17-site table with `npm run study`.

| Setting | Initial fabric | Fresh | 33% | 67% | 100% |
|---|---|---:|---:|---:|---:|
| Earth river | Coarse igneous | .853 | .911 | .956 | .971 |
| Earth volcanic | Contracted lava | .871 | .873 | .874 | .873 |
| Earth desert | Bedded sediment | .836 | .822 | .784 | .758 |
| Mercury | Impact-welded fragments | .825 | .809 | .781 | .748 |
| Venus | Contracted lava | .871 | .873 | .874 | .874 |
| Mars | Contracted lava | .871 | .870 | .852 | .841 |
| Titan channel | Frozen water | .854 | .918 | .962 | .969 |
| Pluto | Frozen water | .854 | .845 | .819 | .783 |
| Comet | Dust aggregate | .654 | .634 | .608 | .609 |

Sphericity is the area of a sphere of equal enclosed volume divided by measured mesh area. A smooth sphere scores 1. Pits, elongation and angular faces all reduce the score. The study uses level 5 mesh detail throughout. The inspector measures level 6 and resolves finer relief. Comparing different resolutions can bias this metric. The reported values describe the generator's behavior. Planetary samples have not been used to calibrate them.

## Source, structure, exposure

**Parent material** selects a color range, nominal bulk density and responses to abrasion and surface loss. **Formation** establishes a particular structure before weathering. Shape, grain scale, joint planes, layering and vesicles modify that structure. The [National Park Service rock guide](https://www.nps.gov/teachers/classrooms/rock-id.htm) describes igneous, sedimentary and metamorphic origins. [Gas release from erupting magma](https://www.nps.gov/subjects/volcanoes/pyroclasts.htm) and [contraction of cooling flows](https://www.nps.gov/subjects/geology/plate-tectonics-continental-hotspots.htm) suggest distinct starting forms.

**Exposure** weights five local processes. Rolling rounds corners, wind abrasion cuts directional facets, cyclic stress opens seams, dissolution or sublimation enlarges hollows, and impacts carve scars. World settings determine which processes are available. For example, an airless site ignores wind input. These are dimensionless geometric rules, with no simulation of elapsed time, fluid dynamics, heat flow or mineral chemistry. The [NPS overview of weathering](https://www.nps.gov/articles/000/weathering-erosion.htm) gives the physical context.

The algorithm samples rays from the center of a welded icosphere. Joint planes define initial faces. Coherent noise, nearest-fragment boundaries, ridges, bands and cavities perturb each radial distance. The radius stays positive. This makes one connected closed mesh and precludes through-holes, undercut caves and detached fragments within a specimen. Vertex colors carry internal patterns into a GLB without image textures. Weathering is normalized back to the selected final dimension, so the experiment compares shapes at equal size and cannot measure material lost.

The [Wentworth grain-size scale](https://pubs.usgs.gov/sir/2007/5254/sir2007-5254.pdf#page=50) motivates the thresholds. Lithos uses the longest axis-aligned span as a size proxy and labels 0.0625–2 mm sand, 2–4 mm granules, 4–64 mm pebbles, 64–256 mm cobbles and 256 mm upward boulders, with upper limits exclusive. The logarithmic sweep ends at 64 m. Density values are rough nominal settings. Mass is volume times that assumed density. A deposit is a deterministic arrangement of separated footprints on a plane, with the reference grain in the center.

## World references and extrapolations

| Setting | Observation or published proposal | Choice in Lithos |
|---|---|---|
| Earth river and desert | Liquid transport and wind abrasion can remove material. | Contrast rounded granite with eroded sandstone ledges. |
| Mercury | [MESSENGER observed bright shallow hollows](https://science.nasa.gov/photojournal/mercury-and-the-deathly-hollows/). Volatile loss is a proposed explanation. | Apply a pale hollow pattern to impact-welded material. This translates a landscape feature to a much smaller scale. |
| Venus | [Volcanism is widespread](https://science.nasa.gov/venus/venus-facts/). | Choose a contracted flow, low thermal cycling and a speculative weathered rind. |
| Mars | [Lake-bed deposits](https://science.nasa.gov/resource/sedimentary-signs-of-a-martian-lakebed-2/) record earlier conditions. [Ventifacts](https://science.nasa.gov/blog/sols-3417-3418-a-view-filled-with-ventifacts/) show wind abrasion. | Separate an ancient sedimentary origin from present-day wind cutting. |
| Moon | [Lunar regolith](https://science.nasa.gov/moon/composition/) includes broken fragments and impact glasses. | Fuse angular fragments, then add impact scars. |
| Bennu and metal asteroid | [OSIRIS-REx reports thermal cracking on Bennu](https://science.nasa.gov/wp-content/uploads/2023/09/osirisrexpresskit-2023.pdf#page=18). | Contrast a weak carbon-rich aggregate with a hypothetical metal-rich fragment of a differentiated body. |
| Titan channel and dunes | [Titan has hydrocarbon liquids and organic sands](https://science.nasa.gov/saturn/moons/titan/facts/). [Sintering of organic grains](https://news.stanford.edu/stories/2022/04/scientists-model-landscape-formation-titan) is a proposed mechanism. | Round water-ice cobbles in a methane channel. Grow lobed organic grains in a separate dune setting. |
| Pluto | [Water ice and more volatile ices coexist](https://science.nasa.gov/dwarf-planets/pluto/facts/). | Use hard water ice as the substrate and alter an implied volatile surface layer. |
| Europa | [Refreezing shallow water is one possible explanation for paired ridges](https://www.nasa.gov/missions/europa-clipper/greenland-ice-jupiter-moon-share-similar-feature/). | Scale a paired ridge and a central crack down to a fragment. |
| Comet | [Cometary material can contain porous aggregates](https://pmc.ncbi.nlm.nih.gov/articles/PMC8793767/). [Rosetta saw dust jets](https://science.nasa.gov/image-article/apod-2023-november-26-a-dust-jet-from-the-surface-of-comet-67p/). | Start from a dust and ice aggregate, then expose a darker pitted surface. |
| Brine, Glass and Ember | Entirely imagined settings. | Try crystal growth and dissolution in brine, wind-cut volcanic glass, and gas-rich volcanic ejecta under thermal stress. |

All color palettes, world process weights and couplings are illustrative. A material override can place ice in a hot environment or metal in an ice shell. The tool intentionally permits such counterfactuals without simulating phase stability.

## River bed

A deposit starts with 45 clasts. The reference stone stays at the origin. A separate random stream assigns secondary material to other stones. Earth river deposits using local material at gravel size and above default to a 35% chance of basalt. This is a visual scenario. Set the chance to zero for a single parent material. Sorting controls the size range. Gap fill tries up to 320 extra grains, with 45 placement attempts each. Raising the fill leaves the earlier positions intact. The minimum modeled long axis is 0.0625 mm.

Each footprint has an enclosing disk. Rejection sampling leaves some open space. The [ground material](../materials/) fills the spaces with relief below the scale of the large clasts. The material follows projected area proxies and does not simulate sediment transport, particle settling or the measured distribution of any river.

## Volcanic fields

The [USGS description of Hawaiian flows](https://pubs.usgs.gov/gip/hawaii/page37.html) distinguishes two surfaces that can form from basalt. Pāhoehoe has a flexible, wrinkled skin. In the model, arcs fold across low lobes and align approximately with nearby lobes. ʻAʻā breaks into jagged clinker. Its fragments use irregular facets, cavities and shorter ridges. [Block flows](https://www.nps.gov/articles/000/block-flows.htm) can carry larger angular fragments with broad faces. The block preset uses andesite. These are static examples of cooled surfaces. There is no simulation of melt viscosity, transport or cooling time.

A ground layer can record a previous event. [Tephra](https://pubs.usgs.gov/pp/p1563/introduction.html) is airborne ejecta. Ash is finer than 2 mm and lapilli are 2–64 mm across. The ash texture represents unresolved fines. A 1.2 m tile carries roughly 35–41 lapilli or cinder cells across. The larger meshes can be fragments brought in later. Clinker from flow breakup and ejected scoria can look similar while having different histories.

**Field** keeps one center specimen and adds up to 24 large, 96 medium and 360 small stones. At minimum sorting their respective long axes span 55–98%, 14.5–41% and 2.2–10.5% of the reference. Higher sorting narrows the log ranges. The small band uses at most 5.6 m as its reference so individual sub-metre stones remain under the largest blocks. The general grain floor still applies. Large fragments use finer meshes. Each band has a separate seed stream. Changing only the number of small stones preserves all earlier positions.

Eight projected axes bound the footprint of each rotated mesh. Candidate positions favor clusters near blocks and widen the search after failed attempts. Sizes, counts, probabilities and spacing are illustrative. This single layer omits stacking, burial and topographic sorting. JSON replays the recipe, GLB stores individual transform and geometry data in metres, and the material ZIP supplies the separately sampled ground.
