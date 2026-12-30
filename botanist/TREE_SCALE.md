# Tree proportions

The default Forest edge birch (specimen seed 207623) stands about 8.02 m tall in the mesh. Its representative blade measures 5.04 × 3.63 cm. The old median length for this individual was 43.22 cm.

From the studies root, run `node botanist/tree-scale.mjs` with Plantae dependencies installed. Add `--samples` for individual records. The audit covers 576 combinations of form, site and seed, including columnar succulents as a leafless control. It uses eight seeds at each applicable reference site and checks the tall Plantae presets in healthy summer conditions. Median values of per-specimen measurements follow. The baseline used the previous generator at `29e7a6e`.

| Study | Form | Samples | Height (m) | Old blade (cm) | Blade (cm) | Width (cm) | Nut (cm) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Botanist | Evergreen broadleaf | 16 | 37.5 | 213.62 | 18.0 | 8.64 | — |
| Botanist | Fan palm | 24 | 14.70 | 450.59 | 106.23 | 199.71 | — |
| Botanist | Clonal cane | 16 | 4.78 | 64.37 | 9.82 | 1.28 | — |
| Botanist | Dry-season broadleaf | 24 | 17.9 | 98.87 | 27.23 | 16.06 | — |
| Botanist | Flat-topped tree | 16 | 4.25 | 26.59 | 3.30 | 1.39 | — |
| Botanist | Water-storing tree | 8 | 25.82 | 136.76 | 8.72 | 2.27 | — |
| Botanist | Columnar succulent | 8 | 3.79 | — | — | — | — |
| Botanist | Hard-leaved oak | 32 | 7.5 | 49.68 | 5.0 | 2.15 | 2.63 |
| Botanist | Open pine | 112 | 24.67 | 73.15 | 16.55 | 0.2 | — |
| Botanist | Laurel forest tree | 16 | 16.74 | 93.81 | 7.87 | 2.99 | — |
| Botanist | Deciduous canopy | 40 | 20.76 | 117.05 | 8.0 | 4.64 | — |
| Botanist | Fir or spruce | 40 | 20.48 | 118.95 | 3.5 | 0.21 | — |
| Botanist | Birch form | 56 | 7.22 | 44.34 | 4.91 | 3.53 | — |
| Botanist | Deciduous conifer | 48 | 5.94 | 25.31 | 2.46 | 0.12 | — |
| Plantae | Growth forms | 8 | 4.06 | 17.81 | 8.01 | 4.65 | — |
| Plantae | Plant lifecycles | 8 | 10.78 | 64.66 | 8.02 | 4.65 | — |
| Plantae | Snags & windfalls | 8 | 12.19 | 77.77 | 8.01 | 4.65 | — |
| Plantae | Seasons & tilt | 8 | 13.01 | 73.57 | 8.01 | 4.65 | — |
| Plantae | Dieback & retention | 8 | 16.68 | 112.04 | 8.01 | 4.65 | — |
| Plantae | Dormant or dead | 8 | 10.86 | 61.62 | 8.01 | 4.65 | — |
| Plantae | Columnar cactus | 8 | 4.8 | — | — | — | — |
| Plantae | Grandidier’s baobab | 8 | 23.26 | 118.68 | 8.63 | 2.24 | — |
| Plantae | Madagascar octopus tree | 8 | 3.7 | 20.55 | 6.45 | 0.35 | — |
| Plantae | Fruit & nuts | 8 | 4.32 | 25.57 | 7.99 | 4.63 | 2.61 |
| Plantae | Rainforest canopy | 8 | 38.79 | 224.91 | 18.03 | 8.66 | — |
| Plantae | Giant sequoia | 8 | 87.64 | 615.59 | 0.45 | 0.12 | — |
| Plantae | Fan palm | 8 | 15.84 | — | 105.98 | 198.12 | — |
| Plantae | Open pine | 8 | 30.97 | — | 16.97 | 0.2 | — |
| Plantae | Coastal conifers | 8 | 47.32 | 309.4 | 2.5 | 0.15 | — |

Height uses bounding boxes of the rendered meshes, including transformed instance bounds. A broadleaf or needle entry represents the blade at a shoot attachment. The actual spray has several blades with small seeded variations. For a baobab the measurement is a leaflet, for a palm a fan, and for acacia the compound leaf. The palm columns use blade radius and the span across generated rays, excluding the petiole and dry skirt. Nutrient supply, shoot counts and taper remain illustrative. The table is a check on proportions, with no claim to predict a particular living tree.

The fan palm approximates a California fan palm. At 24 Botanist sites and seeds, the median crown spans 4.79 m on a 61 cm basal trunk. The 44 living fronds in the median crown form a terminal rosette. Reference dimensions come from [USDA Forest Service](https://www.fs.usda.gov/nsl/Wpsm%202008/VWYZ%20genera.pdf#page=20) and [World Agroforestry](https://apps.worldagroforestry.org/usefultrees/pdflib/Washingtonia_filifera_ERI.pdf). The palm is a structural analogue in the tropical survey. Its modeled occurrence does not describe the native range of this species.

The open pine uses a 34 m potential axis. The previous 17 m setting gave a median height of 13.18 m at the same 112 sites and seeds. This profile takes inspiration from [Pacific ponderosa pine](https://research.fs.usda.gov/feis/species-reviews/pinponp) and allows retention of dead lower branches as the crown rises. The dedicated Plantae preset is new. See the [gravity and climate comparison](../plantae/height.csv) for a separate five-seed run across all presets.

## Checking the other growth forms

[Compare the 67 silhouettes at seed 25486](forms-25486.webp). The first 29 are Plantae presets. The remaining 38 use the first survey containing each Botanist form, in site and habitat order at zero spread and position. The generator seed for each thumbnail is fixed independently of the survey. Each plant fills its own frame. Read the caption for its height or lichen span.

Run `node --test botanist/test/architecture.test.js plantae/test/forms.test.js` from the studies root. The mixed stand test grows nine plants for each of those 67 inputs, applies local competition and checks the attachment points again. It also checks for leafless cacti, unbranched grass shoots, small shrub leaves, bounded liana blades and the distinction between palms and their understory. Further checks exercise the two seed extremes, juvenile growth and the position of mature crowns. These checks catch structural regressions. They cannot establish the accuracy of a species identification or its natural range of sizes.

## Calibration

The [profiles](../plantae/src/foliage.js) use reference species to choose the order of magnitude. The [silver birch](https://landscapeplants.oregonstate.edu/plants/betula-pendula) range is 2.5–7.5 cm. The [holm oak](https://landscapeplants.oregonstate.edu/plants/quercus-ilex) reference gives acorns of 2–3.5 cm. The oak sample median dropped from 33.85 cm to 2.63 cm. Other references include [beech](https://landscapeplants.oregonstate.edu/plants/fagus-sylvatica), [bay laurel](https://landscapeplants.oregonstate.edu/plants/laurus-nobilis) and [hazel](https://landscapeplants.oregonstate.edu/plants/corylus-avellana).

Conifer profiles draw on [grand fir](https://landscapeplants.oregonstate.edu/plants/abies-grandis), [ponderosa pine](https://landscapeplants.oregonstate.edu/plants/pinus-ponderosa), [European larch](https://landscapeplants.oregonstate.edu/plants/larix-decidua), [giant sequoia](https://landscapeplants.oregonstate.edu/plants/sequoiadendron-giganteum) and [Douglas fir](https://landscapeplants.oregonstate.edu/plants/pseudotsuga-menziesii). Grouped branchlets carry representative needles. Dense thumbnails omit some blades and folds. The full GLB uses `EXT_mesh_gpu_instancing` for repeated sprays.

Other profiles draw on [fan palm](https://apps.worldagroforestry.org/usefultrees/pdflib/Washingtonia_filifera_ERI.pdf), [baobab](https://plantuse.plantnet.org/en/Adansonia_grandidieri_%28PROTA%29), [octopus tree](https://botany.cz/en/didierea-madagascariensis/), [tropical canopy](https://www.nparks.gov.sg/florafaunaweb/flora/4/0/4009), [acacia](https://www.feedipedia.org/node/343), [teak](https://powo.science.kew.org/taxon/urn%3Alsid%3Aipni.org%3Anames%3A864923-1/general-information) and [bamboo](https://research.fs.usda.gov/feis/species-reviews/phyaur).
