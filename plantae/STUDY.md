# How many controls buy most of the visible diversity?

## First experiment

At a fixed budget of 64 specimens, **dominance and branching** are the most useful pair among the three pairs tested. The two controls independently change how many shoots emerge at the base and how those shoots subdivide. Wetness adds another useful distinction, particularly between spreading terrestrial and buoyant forms.

| Swept values | Sampling | Seed 1729 | Seed 7 | Seed 199 |
|---|---|---:|---:|---:|
| Wetness, dominance, branching | 4 × 4 × 4 | 34 | 33 | 30 |
| Dominance, branching | 8 × 8 | 33 | 32 | 32 |
| Wetness, branching | 8 × 8 | 10 | 11 | 9 |
| Wetness, dominance | 8 × 8 | 16 | 16 | 15 |
| Spread, blade width, rigidity | 4 × 4 × 4 | 4 | 6 | 5 |
| Wetness, temperature, photon flux | 4 × 4 × 4 | 4 | 5 | 4 |

Run `npm run study` to reproduce the table. The entries count occupied **shape bins**. All unswept values use the Growth forms base. Each plant is measured by its height relative to twice its maximum horizontal radius, its shoot count, and one plus estimated blade area divided by the area of its enclosing horizontal disk. Height and radius are estimated from stem points and blade tips. Blade area uses 1.35 × length × half-width. Each descriptor is binned by the floor of its base-two logarithm. A combination counts once, regardless of how many specimens land there.

The metric explicitly rewards new shoot counts. It overlooks absolute size, pigments, many differences in leaf shape, attachment patterns and much of the silhouette. Two sweeps with similar scores can occupy different bins. Changing the thresholds or the base genome can change the ranking. These are internal comparisons on three seeds. A useful follow-up would compare several viewpoints with blind human similarity judgments, then test the ranking on unseen genomes. [Mouret and Clune's MAP-Elites](https://arxiv.org/abs/1504.04909) motivates mapping occupied bins. This experiment uses exhaustive grids without selection or optimization.

## A small developmental program

A shoot grows a chain of internodes, buds along the chain create shorter copies, and terminal nodes carry blades or reproductive structures. Branch order is bounded at three beyond the primary shoot. Growth depends on position, orientation and local conditions. This is a recursive geometric model inspired by [L-systems](https://algorithmicbotany.org/papers/modeling-plant-development-with-l-systems.html), [positional modeling](https://www.algorithmicbotany.org/papers/positional.sig2001.html) and [Karl Sims's parameterized plants](https://www.karlsims.com/papers/siggraph91-backup.html). It has no molecular DNA simulation. The inherited vector is a compact recipe for growth rules.

| Control | What changes |
|---|---|
| Potential axis length | Logarithmic sweep from 2.5 cm to 100 m. Realized length responds to resources. |
| Dominance | Basal shoot number, posture and relative vigor of laterals |
| Branching | Number of activated buds and recursive depth |
| Spread | Departure angle between parent and child shoots |
| Rigidity | Curvature, taper, bark and mechanical posture |
| Blade width | Bare tips at zero, narrow blades, broad folded surfaces |
| Stem storage | Ribbed fleshy stems at low rigidity, swollen woody trunks at high rigidity |
| Extension | Independent axes, linked underground rhizomes, surface runners, or a helix around an implicit support |
| Reproduction | No visible organs, flowers, fleshy berries or shell-and-cap nuts at corresponding sites |
| Pigment | Relative photon response and a display color under white illumination |

The named studies change inputs to shared geometry rules. A [saguaro's pleats and spines](https://npgallery.nps.gov/HFC/AssetDetail/3e3787d328ec4ba18b58e32417f2c873) and the thick stems of [Madagascar ocotillo](https://www.kew.org/plants/madagascar-ocotillo) motivate a storage axis. Compare the [octopus tree](https://botany.cz/en/didierea-madagascariensis/) with [Grandidier’s baobab](https://powo.science.kew.org/taxon/urn:lsid:ipni.org:names:558630-1). Storage currently affects structure only. The model has no internal water reservoir.

A [rhizome](https://extension.umn.edu/agriculture/crop-production/forages/forage-legumes) links vegetative offspring. [Twining](https://extension.illinois.edu/flowers/attachment-methods) describes how a shoot climbs. A vine can still flower and bear fruit. This distinction keeps extension and sexual structures independently selectable. The model emits visible organs and attachment locations. Fertilization, dispersal, inheritance across generations, support discovery and colony resource transfers remain open problems.

The 3D grid wraps square XY panels in reading order at successive Z levels. In 6D or 8D, successive axis pairs encode increasingly large blocks of columns and rows. With two samples on eight axes, every one of the 256 combinations has a unique cell in a 16 × 16 matrix. Unused cells on incomplete cube rows are null. Numeric axes sample linearly except for axis length, photon flux and CO₂. Categorical axes subsample ordered choices.

## Growth forms beyond a branching crown

Choose **Extension** as an axis of a two-dimensional study and select ten samples per axis to compare all growth strategies. Two to six samples retain the original six choices for saved grids.

- [Pinnate fern](https://splativerse.github.io/studies/plantae/dist/plantae.html#fern) grows curved fronds from a short rhizome. The readout measures one pinna, a subdivision of a frond. See the [University of Georgia guide to ferns](https://fieldreport.caes.uga.edu/publications/B987-2/native-plants-for-georgia-part-ii-ferns/).
- [Desert rosette](https://splativerse.github.io/studies/plantae/dist/plantae.html#rosette) packs fleshy blades around a short central stem. The outer leaves spread and the younger inner leaves point up. [Agave](https://landscapeplants.oregonstate.edu/agave) provides the reference habit.
- [Cushion plant](https://splativerse.github.io/studies/plantae/dist/plantae.html#cushion) forms a low dome of leafy shoots. Spread changes the footprint. The geometry assumes a level rooting surface.
- [Kelp bed](https://splativerse.github.io/studies/plantae/dist/plantae.html#kelp) carries undulating blades on several stipes with a common current direction, a basal holdfast and floats in the detailed mesh. [NOAA's kelp forests](https://oceantoday.noaa.gov/underwaterforests/) informed this buoyant form. The bend is prescribed and the model does not simulate fluid forces.

These four growth forms use mature crown radius to space neighbors. Their leaves and axes use the same growth and shedding rules as the other studies. The controls can combine traits beyond those seen in nature. For example, reproductive structures are independent of extension.

The [grass](https://forages.oregonstate.edu/nfgc/eo/onlineforagecurriculum/instructormaterials/availabletopics/grasses/characteristics) model places alternating blades low on the shoot. A narrow underground rhizome or surface runner can link shoots. [Bamboo](https://extension.umd.edu/resource/containing-and-removing-bamboo) uses taller jointed culms with lateral branches higher up. The savanna tree has a single leader and spreading limbs that flatten near the crown. For a [comparison across both studies](https://github.com/splativerse/studies/blob/main/botanist/TREE_SCALE.md), read the height labels alongside the silhouettes.

## How tall is a mature plant?

Try [Open pine](https://splativerse.github.io/studies/plantae/dist/plantae.html#pine). At age 50, lock the view and move gravity from 1 to 2 g. The [height measurements](height.csv) report medians across five seeds for every Plantae preset. Run `node scripts/height.js` in Plantae to reproduce them. The reference cases use preset climates. The cold, dry comparison sets growing temperature to −5 °C and wetness to 10. The kelp experiment skips dry conditions. These extreme settings test the geometry and say nothing about survival.

The inherited axis length sets a potential. Light, gas exchange, temperature, moisture and immersion set the shoot length at Earth gravity. For upright plants, the relative support length then scales with gravity to the power −1/3. This borrows the fixed-section scaling from [Greenhill self-buckling models](https://www.nature.com/articles/s41598-022-06041-w). The primary basal radius stays fixed in a gravity comparison. The low-gravity gain stops at 35%. Twining plants carry 18% of the change in load. Immersion progressively offsets it. Lichen branches respond to gravity while the host and horizontal colony keep their scale.

Lifting a metre of water at 1 g costs about 0.00981 MPa of pressure head. See [Transporting water to the tops of trees](https://physicstoday.aip.org/quick-study/transporting-water-to-the-tops-of-trees). The assumed available head is 0.45 + 0.85 × water availability in MPa. Divide by 0.00980665 times gravity in Earth units for a second bound on mature axis length. The model uses the smaller of the two lengths for land plants. Local atmospheric pressure stays independent of gravity. An organism adapted to another planet could have different tissue strength, buoyancy and water transport.

Both limits constrain the initial mature axis. The actual height includes crown geometry, shoot inclination and later life stages. Continued growth can extend the axis. Mesh bounds may slightly overestimate a curved spray. The lichen readout uses the longest dimension of the thallus. Older files default to 1 g.

## What the planet provides

[Köppen–Geiger](https://essd.copernicus.org/articles/13/5087/2021/) uses temperature and precipitation patterns. The atlas accepts local growing conditions directly. It does not compute climate classes or infer a unique species from a climate label. A [lichen](https://home.nps.gov/deto/learn/nature/lichens.htm) is a symbiotic system, [kelp](https://oceantoday.noaa.gov/underwaterforests/) is brown algae, and a rainforest is a community. Here the first two are structural analogues, and a rainforest study represents a canopy plant or its immediate neighborhood.

- **Wetness and substrate** set a bounded water supply. The scale describes a regime from arid to submerged. It is an index, independent of relative humidity. Texture weights approximate water retention, inspired by [USDA soil water capacity](https://www.nrcs.usda.gov/sites/default/files/2022-10/nrcs142p2_051590.pdf). At wetness 75–100, stems increasingly bend with a fixed flow, atmospheric gas effects fade out and dissolved carbon availability is held constant.
- **Temperature, air pressure, O₂ and CO₂** affect a growth score. CO₂ partial pressure in Pa equals pressure in kPa times ppm divided by 1000. O₂ partial pressure in kPa equals pressure times the oxygen fraction. The carbon response includes an oxygen-dependent penalty and a low-oxygen penalty. This simplified curve takes cues from [C₃ photosynthesis modeling](https://gmd.copernicus.org/articles/13/1545/2020/). It has no gas exchange solver, respiration budget or calibrated species tolerances.
- **Photon flux and spectrum** describe photons arriving at the organism. The four bands span 400–500, 500–600, 600–700 and 700–750 nm. Weighted flux equals total photon flux times the dot product of the band fractions and the pigment response. [Kiang et al.](https://pubmed.ncbi.nlm.nih.gov/17407410/) modeled how stars and atmospheres shape available wavelengths. The four spectra and pigment weights here are invented scenarios. Display colors are illustrative. The program does not infer a pigment color from stellar type.
- The score combines thermal suitability, water, atmospheric or dissolved supply and weighted light. A minimum 12% of potential length keeps severely constrained forms visible. Score zero is possible. Survival, mass balance and evolutionary fitness cannot be inferred from it.

## Cooperation, competition and time

The focal plant and eight neighbors first grow independently. Approximate crown disks intercept light on a 48 × 48 horizontal grid, in height order. Overlap slows drying. Nearby stems also draw water. A second growth pass applies these changes simultaneously. In Mixed mode four neighbors vary in size, posture and leaf width within the focal growth form. Leafless plants stay leafless and grasses retain unbranched shoots. A palm stand instead mixes five palms with four shorter broadleaf plants. This is a single interaction step. Canopy estimates describe the first pass. There is no kin recognition, intentional cooperation or evolutionary search. [Self-organizing tree models](https://algorithmicbotany.org/papers/selforg.sig2009.html) and [space colonization](https://www.algorithmicbotany.org/papers/colonization.egwnp2007.html) describe ways to model local bud competition more closely.

[Prairie grass](https://splativerse.github.io/studies/plantae/dist/plantae.html#prairie) adds a visual layer of vegetative repeats in Stand and Mixed. Grass density at zero shows just the nine simulated individuals. Higher values fill a seeded set of up to 784 candidate locations, based on shoot reach and available water. Each extra clump borrows a nearby plant’s geometry at its actual scale with a new rotation. The density percentage controls sampling intensity. It does not measure canopy cover. Competition, turnover and the detritus ledger still describe the nine original plants. The JSON ground recipe lists placements with `source` indexing the original members. GLB uses `EXT_mesh_gpu_instancing` for the extra clumps.

At seed 1729 the desert rosette scores 26 alone, 22 surrounded without shelter, and 35 with shelter. Prairie grass scores 69, 56 and 56 respectively. Shelter changes the outcome for the rosette and has little effect on the grass at this spacing. Empirical motivation comes from [grassland light competition](https://pubmed.ncbi.nlm.nih.gov/19407202/) and [shade under drought](https://pubmed.ncbi.nlm.nih.gov/25836337/). The scores are uncalibrated.

The detritus model assumes continual replacement. It derives annual inputs from blade area and thickness proxies, primary axes and lateral segments. For each pool, surface stock plus new input loses a fraction to decay, then transfers a fraction of the remainder to burial. Total input equals surface stock plus cumulative decay plus cumulative burial. A reduced geometry sample illustrates the surface material. Buried volume stays in the ledger. Volume is a proxy distinct from carbon mass. The model omits compaction, nutrient return, decay after burial, sediment supply and geological transformation.

[Carboniferous fossil evidence](https://pmc.ncbi.nlm.nih.gov/articles/PMC4780611/) includes decomposed tissue and fungal damage. To explore resistant wood, reduce wood decay capacity while keeping blade decay active. To explore preservation by a wet site, raise wetness. Disabling decomposition entirely is a counterfactual. A future simulator could also feed [dead wood and litter](https://research.fs.usda.gov/treesearch/54797) back into establishment sites.

## Generative age and windfall

Each age is a reproducible snapshot of one seeded shoot graph. Age 0 starts with a primary shoot and, on leafy plants, a transient pair of blades. Branch birth depends on order and attachment height. Young shoots extend from their current parent node, thicken and expand their blades. Reproductive sites emerge near maturity. Age 50 recovers the original mature plant. The scale describes development, independent of calendar years and seasonal phase.

**Continued growth** lets the primary shoot extend by up to 42% beyond maturity. Girth increases faster on rigid plants, with limited turnover of older branches. **Lifespan** increases dieback from age 57 to 93. Manual damage sets a lower bound. A retained dead limb can still lose individual twigs. A limb that releases carries all the twigs still attached. Inspect the separate parent indices in `plant.shed.axes` and the counts of released pieces in `plant.life`. Colors, release times, leaf drift and settling are illustrative. One dropped blade represents a shed spray. The volume estimate counts the modeled blades in that spray. Crown detail and physical organ size are separate. See the [tree scale audit](../botanist/TREE_SCALE.md) for measurements and sources.

At the end of life, Natural draws from a durability proxy of 0.92 × effective rigidity + 0.08 × bottle-stem expression. Submergence reduces effective rigidity. Higher durability raises the chance of a snag or woody windfall over soft collapse. The same rule applies across growth forms. A seeded windfall can strip the trunk, preserve the remaining crown or carry some limbs. Forced outcomes let you compare the same structure. Between ages 95 and 100 the stem pivots at its foot and branches bend against a flat floor. Whole downed stems enter the initial stock once. These are visual hypotheses, with no measured mortality rates, fracture simulation or terrain collisions.

Zero accumulation shows discrete drops. Positive accumulation switches to a bounded sample from the replacement-patch ledger. Hiding drops changes only the preview. A saved GLB contains the geometry at the selected age, and JSON permits regeneration at another age.

## Separating dormancy, dieback and branch retention

**Seasons & tilt** varies orbital position across columns, the proportion of seasonal foliage down rows, and axial tilt across panels. The base tree uses 23.44° tilt at 52° north. At each sampled phase, the same seed builds the mature architecture before applying seasonal changes. The orbital slider in the inspector preserves the camera. A location at the opposite latitude experiences the reversed seasonal cycle.

For a circular orbit with a 24-hour rotation, solar declination is the arcsine of the product of sine of tilt and sine of orbital longitude. The northward equinox is 0°, northern summer solstice 90°, southward equinox 180° and northern winter solstice 270°. The model converts declination and latitude to a [sunset hour angle and day length](https://www.fao.org/aquastat/py-wapor/et_look_rsts/solar_radiation.html), clamping for polar day and night. It uses 12 hours when the idealized sun lies exactly on the horizon throughout the day. Orbit sweeps omit 360° because it repeats 0°.

Daylight geometry is analytical. The temperature, bud activity, leaf color and leaf drop curves in [model.js](src/model.js) and [season.js](src/season.js) are illustrative. The temperature control supplies the local warm-season baseline. The model subtracts 32 °C times the difference between the summer maximum and current value of sin(latitude) × sin(declination). Short days or cold conditions suppress activity. Temperatures at or below 1 °C or days of 8.75 hours or less produce full dormancy. Earth-like thresholds are assumptions for this study. The model omits seasonal lag, stored reserves and chilling requirements. [Evergreen trees can pause growth while retaining needles](https://extension.psu.edu/silent-survivors-the-winter-life-of-trees). Deciduousness independently controls foliage loss, including intermediate states.

**Dieback & retention** changes the severity of damage horizontally and the tendency to retain dead limbs vertically. Seeded branch thresholds favor the loss of lower limbs first. The dieback percentage is a severity input. The inspector reports the actual attached and shed counts. At maturity with full manual dieback, primary stems stay standing with no living foliage or reproductive structures. Branch retention changes the remaining skeleton. An intact snag keeps its twigs, followed by successively barer forms as retention decreases. These are static possibilities inspired by [Forest Service snag classes](https://research.fs.usda.gov/download/treesearch/27664.pdf#page=6). No rate of trunk collapse or automatic progression through decay stages is assumed.

**Dormant or dead** crosses both effects. A living, leafless crown can flush again in summer. A dead axis cannot. The GLB groups retained dead wood separately. The stand estimates competition during establishment from the full crown, then uses current foliage and activity for present shade and water demand. A shared condition applies across the patch.

**Spring renewal** varies leaf regrowth across columns and flower opening down rows. Keep age at 50 and hold the seed fixed. Each control sets a ceiling from 0 to 100% on what the season permits. At 100% the orbit drives the cycle. At 0% the corresponding growth stays hidden. Neither control changes the underlying shoots or revives dead wood.

Deciduousness selects the fraction of leaf sites that renew. A fixed rank staggers bud break so that the last leaves shed return first. Each blade or spray starts small, then unfolds. Its contribution to stand shade scales with the square of its expansion. Pending sites contribute neither shade nor litter. Flowers return to mature living sites, growing in size as their petals unfold. The flower control leaves fruit, nuts and seed heads alone.

Detached branches and shed leaves enter the initial detritus stock once per snapshot. This includes foliage lost to dormancy. Attached dead branches have no recurring turnover. The ledger balances initial stock plus recurring inputs against surface stock, burial and decay. Each orbital position is an independent snapshot, so moving the slider never accumulates detritus across years.

## Fan palm

The [fan palm](https://splativerse.github.io/studies/plantae/dist/plantae.html#palm) has a single, gently tapering column. Living fronds form a terminal rosette. Petioles carry curved, pleated blades with free tips. Older fronds hang below the crown. Retention controls the dry skirt. The inspector measures span from the generated fan rays. Seed 25486 in Mixed pairs five palms with four smaller plants whose foliage follows their own branching habit. The ground texture shows narrow fragments. Intact dropped fronds use geometry.

The model takes its general form from [Oregon State’s California fan palm description](https://landscapeplants.oregonstate.edu/plants/washingtonia-filifera) and its dimensions from the [USDA Forest Service](https://www.fs.usda.gov/nsl/Wpsm%202008/VWYZ%20genera.pdf#page=20) and [World Agroforestry](https://apps.worldagroforestry.org/usefultrees/pdflib/Washingtonia_filifera_ERI.pdf). It omits individual marginal threads, petiole teeth and detailed inflorescences.

## Surface lichens

The [lichen example](https://splativerse.github.io/studies/plantae/dist/plantae.html#lichen) grows a continuous thallus over a rock outcrop or a section of bark. Both use the same surface coordinates as the host. A clipped, lobed margin follows the relief and the upright shoots start on shared vertices. Age affects spread and dieback. Hide the substrate to check the attachments. The GLB retains separate meshes for substrate, thallus, branches and fruiting discs where present.

The [Australian National Botanic Gardens introduction](https://anbg.gov.au/lichen/what-is-lichen.html) describes the variety of growth forms. Here a continuous control blends visual features. A lichen is a symbiosis, with no attempt here to simulate partner metabolism or colonization of arbitrary meshes.

## Coconut palm

The [Botanist beach](https://splativerse.github.io/studies/botanist/dist/botanist.html#beach) uses a second palm profile. A single leaning stem carries a spiral of arching fronds. Pairs of narrow leaflets attach along each curved midrib. The detailed mesh uses 82 steps along the frond and the preview groups leaflets into 24 steps. The [University of Florida reference](https://apirs.plants.ifas.ufl.edu/site/assets/files/380407/380407.pdf#page=142) informed the target length and proportions. The crown is a growth-form approximation. Fruit clusters are outside this model.
