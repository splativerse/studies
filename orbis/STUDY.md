# Orbis field notes

## When does a core become a giant?

[Core accretion](https://science.nasa.gov/exoplanets/how-do-planets-form/) begins with the accumulation of solid material. A growing body may bind gas, whose cooling allows additional gas to flow in. A core can reach a substantial mass too late to collect a thick envelope. There is [no universal critical mass](https://arxiv.org/abs/1311.0011). Giant planets may also form through [direct collapse in a disk](https://science.nasa.gov/exoplanets/resources/life-and-death/chapter-3/), a separate pathway outside this calculation.

For a controlled comparison, each cell is an independent scenario. Mass is measured in Earth masses and time in millions of years. The [growth model](src/model.js) prescribes an available solid inventory S and assembly timescale g. Accumulated solid mass is S × (1 − exp(−3t/g))³. This smooth curve replaces individual sticking, fragmentation and impact events. The growing envelope has mass G. For current solid mass M, we use

```text
τ = cooling time × (10 / M)³
dG/dt = min(500, M × (1 + 9G/M)² / (10τ))
```

The acceleration is a study assumption. At fixed M, integrating the uncapped equation gives G = M after one τ. This [crossover](https://arxiv.org/abs/1203.6271) is a useful milestone. The supply rate ceiling and the total gas budget then limit growth. The integrator uses 512 intervals per disk lifetime, truncating the last step at the selected age. No new disk gas arrives after dispersal. Late solid growth can still dilute the envelope fraction.

The loss experiment removes an assigned fraction of captured gas over 500 Myr after clearing. [Atmospheric escape observations](https://science.nasa.gov/missions/hubble/puffy-planets-lose-atmospheres-become-super-earths/) motivate the experiment. Estimating that fraction from stellar XUV history, radius and gravity would need a separate model. A grid is a sensitivity study. Counts of cells do not estimate the abundance of planets.

## Classification

[Planet classes](https://splativerse.github.io/studies/orbis/dist/orbis.html#classes) borrows the four questions and much of the numerical scale from [SpaceEngine’s planet classification](https://spaceengine.org/news/blog170924/). The [Orbis rules](src/classification.js) give each answer its own label. They describe an assumed inventory and climate. A measured mass and radius alone would leave many of these choices open.

Try **Rock and sea** and **Methane lakes**. The first has little water by mass but extensive seas. The second has abundant water locked in ice and a much smaller area of exposed hydrocarbons. The word *water-rich* refers to the whole body. *Lakes* describes the surface of any liquid.

### Temperature and surface

| Temperature | Frigid | Cold | Cool | Temperate | Warm | Hot | Torrid |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Lower edge in K | 0 | 90 | 170 | 250 | 330 | 500 | 1,000 |

Growth and impact scenarios supply an equilibrium estimate. Specimens use the entered surface temperature, or a reference level for deep envelopes. If this field is blank, the temperature band is explicitly labeled as an equilibrium estimate. The older thermal code, shell and portrait follow the same choice. Temperate says nothing about habitability.

[Venus](https://nssdc.gsfc.nasa.gov/planetary/factsheet/venusfact.html) illustrates the difference. Its surface reaches 737 K despite an equilibrium estimate of 226.6 K. The [runaway greenhouse](https://science.nasa.gov/venus/venus-facts/) label is a scenario input. A positive temperature difference alone cannot identify the cause. For [Mercury](https://nssdc.gsfc.nasa.gov/planetary/factsheet/mercuryfact.html), we use the 440 K average and the published upper pressure bound. The reference portraits, abundances and interiors are illustrative. The dominant gas describes atmospheric composition separately from the whole-body budget.

| Surface pressure in bar | Below 10⁻⁹ | From 10⁻⁹ | From 0.001 | From 0.1 | From 10 | From 100 |
| --- | --- | --- | --- | --- | --- | --- |
| Pressure class | Airless | Trace | Thin | Moderate | Dense | Massive |

These labels use surface pressure alone. Computing local gas density would also require composition, temperature and an equation of state.

| Exposed surface | Orbis rule |
| --- | --- |
| Airless | Pressure below one nanobar (10⁻⁹ bar). This takes priority over any entered liquid cover. |
| Dry | At least one nanobar with no exposed liquid |
| Lakes | Liquid cover above zero and below 10% |
| Seas | At least 10% but less than 100% |
| Global ocean | 100% coverage by any liquid |
| Ice-floored ocean | A global water ocean at least 200 km deep with condensed water in the inventory and an explicit ice VI or VII floor |

The area and depth cuts are study choices. [Ice phase boundaries](https://iapws.org/technical-guidance/release/MeltSub) depend on pressure and temperature. Orbis leaves the floor phase to the operator. A blank pressure gives *Surface unknown*. A deep envelope gives *No exposed surface*. The surface sampler estimates a shoreline from 2,048 equal-area samples on the seeded sphere. The portrait and Gaussian field use that same estimate. Coverage can differ slightly from the target. No climate or liquid stability solver enforces consistency between inputs.

### Composition and mass

Enter each constituent once, as a percentage of the entire body. Carbon compounds include carbides, CO and methane. Other volatiles can include ammonia. Silicates fill the remainder. Strict thresholds apply in this order, and overlapping matches are retained in the saved study.

1. **H/He-rich** above 25% hydrogen and helium
2. **Metal-rich** above 50% metal
3. **Carbon-rich** above 25% carbon and carbon compounds
4. **Water-rich** above 25% condensed water, including ice

Among the remaining cases, **Volatile envelope** covers at least 1% H/He, over 25% other volatiles or over 25% water as vapor or supercritical fluid. **Rocky** is the residual class. The 1% gas threshold comes from the existing Orbis shell model and hides the surface even when a solid composition wins. The deep ocean and supercritical examples both have 55% water and a mass of three Earths. Switching their water phase changes which mass scale applies.

| Mass scale | Micro | Mini | Sub | No prefix | Super | Mega |
| --- | --- | --- | --- | --- | --- | --- |
| Earth · solid compositions, M⊕ | 0 | 0.002 | 0.02 | 0.2 | 2 | 10 |
| Neptune · volatile envelope, M⊕ | — | 0 | 4 | 10 | 25 | 62.5 |
| Jupiter · H/He-rich, M♃ | — | — | 0 | 0.2 | 2 | 10 |

Entries are inclusive lower edges. The editor uses 318 Earth masses per Jupiter, rounded from [JPL’s planetary masses](https://ssd.jpl.nasa.gov/planets/phys_par.html). Auto keeps the growth atlas’s irregular shape below 0.0001 Earth masses for exposed bodies. Select Round or Irregular to change this assumption. Irregular bodies skip the mass prefix. The upper mass bins say nothing about fusion.

**Edit in Planet classes** copies mass, temperature, texture seed and bulk shares. On growth tracks the dry metal share comes from the cutaway slider. Delivered volatiles stand in for condensed water. Impact copies count both buried and exposed water and include metal mixed into the mantle. The new specimen starts with unknown pressure and its own schematic layers. It does not continue the formation history. For the illustrative cutaway, carbon compounds use 3 g/cm³, other volatiles 1.3 and the hot water envelope 0.8.

### What if

The [table generator](src/scenarios.js) crosses nine combinations of temperature and heating with seven surface requests. Each of four solid compositions gets eight pressure and gas pairs. The two deep envelopes each get one atmospheric state because they lack a surface pressure reference. This produces (4 × 8 + 2) × 9 × 7 = 2,142 cases. Some are deliberately inconsistent. Counts describe these choices alone.

Use the checkboxes to hold one or more input groups from the current specimen. **Generate table** takes a snapshot. Opening a row copies its inputs into the editor and leaves the table unchanged. Change the seed to vary geography. It has no effect on these checks. **Download filtered CSV** includes every matching case across all pages, the current seed, the input fields, the name and the reasons. Blank temperatures and pressures denote unknown values. Units are K, bar, Earth masses, km and percent by mass or area. **Save study** records the selected specimen and its check. Filters and table snapshots last only for the browser session.

#### Reading the result

The [screen](src/climate.js) tests a uniform surface with one pure liquid. **Excluded** means at least one requested condition breaks an assumption. **Review** means a check remains unresolved. **Pass** means the checks found no conflict. The screen cannot establish atmospheric retention, climate stability or habitability.

- A deep envelope hides a proposed liquid surface. An airless world cannot sustain exposed liquid or greenhouse heating in this experiment. A greenhouse scenario below 0.1 bar or without a positive temperature offset calls for review. The temperature pair and heating label are inputs. The screen does not derive opacity.
- For [water](https://webbook.nist.gov/cgi/cbook.cgi?ID=C7732185&Mask=4), [methane](https://webbook.nist.gov/cgi/cbook.cgi?ID=C74828&Mask=4) and [ammonia](https://webbook.nist.gov/cgi/cbook.cgi?ID=C7664417&Mask=4), the screen checks triple-point pressure, critical temperature and approximate freezing. Below freezing, the screen defers to review within 2 K of the transition or above 10 bar. Mixed hydrocarbons, brines and other liquids need separate phase data.
- In the published NIST Antoine fit intervals, log₁₀(P in bar) = A − B/(T in K + C). Below 98% of the vapor pressure, the exposed liquid boils in this model. The ±2% band, gaps in the fits and otherwise unresolved cases above 100 bar go to review. At 390 K water fails at one bar and passes this boiling check at ten bar.
- Atmospheric condensation is a review flag. Total pressure gives an upper bound on partial pressure. Orbis uses [nitrogen](https://webbook.nist.gov/cgi/cbook.cgi?ID=C7727379&Mask=4) and [carbon dioxide](https://webbook.nist.gov/cgi/cbook.cgi?ID=C124389&Mask=4) phase data and the three liquid fits. The CO₂ check above the triple temperature flags pressures at or above the triple pressure until the critical temperature. This is a broad screen. It does not solve the gas mixture.
- An exposed liquid needs a matching inventory. Methane draws on carbon compounds and ammonia on other volatiles. The water check estimates a sphere of radius 6,371 km × mass in Earth units raised to the one-third power. For mean depth d and radius R the minimum water share in percent is approximated as coverage in percent × [1 − (1 − d/R)³] / 5.51. This uses water density 1 g/cm³ and an Earth-like mean density. A shortfall triggers review, and a requirement above twice the available water triggers exclusion under this approximation. The factor of two is a study tolerance. The estimate ignores compression, local basins and ice at depth.

### Growth code

The code is a local convention inspired by [Russell’s proposed composition groups](https://arxiv.org/abs/2108.03343), extended here to low masses. The letter depends on mass fractions. Below 0.01% H/He, R means rock and I indicates at least 0.2% of total mass arrived as volatile solids. E begins at 0.01% gas, N at 1%, G at 50%. An N code alone cannot establish the presence of ice. The volatile inventory says nothing about its current phase.

The digit 0–9 increases through mass thresholds of 10⁻¹², 10⁻⁸, 10⁻⁴, 0.01, 0.3, 2, 10, 50 and 1,300 Earth masses. The thermal suffix T0–T9 runs from hot to cold with boundaries at 1,500, 900, 500, 350, 250, 180, 120, 80 and 40 K. Equilibrium temperature is 278.3 K × (0.7 × incident flux in Earth units)¼. The model assumes Bond albedo 0.3 and complete heat redistribution.

## How a shell responds

[Worldbuilding Pasta’s survey of alternative tectonics](https://worldbuildingpasta.blogspot.com/2020/01/an-apple-pie-from-scratch-part-vb.html) prompted this experiment. Numerical studies suggest [history can affect which regime persists](https://iopscience.iop.org/article/10.1088/0004-637X/755/2/132) and [intrusive magmatism can favor a squishy lid](https://agupubs.onlinelibrary.wiley.com/doi/10.1029/2019GC008756). [Io](https://ntrs.nasa.gov/search.jsp?R=20110007901) motivates the high tidal heating end. [Europa](https://www.jpl.nasa.gov/news/scientists-find-evidence-of-diving-tectonic-plates-on-europa/) motivates mobile ice.

Orbis uses a decision tree, with the following explicit hypotheses.

- Gas fractions above or equal to 1% hide the solid surface. Below 10⁻⁴ Earth masses, an irregular shape stands in for unresolved rubble. Small bodies can still [differentiate internally](https://science.nasa.gov/solar-system/asteroids/4-vesta/).
- Modeled heat in mW/m² is 90 × M⁰·³ × exp((4500 − t)/4200) plus imposed tides. The conductive length scale kΔT/q uses k = 3 W/(m K) and contrasts of 150 K for ice and 1,200 K for rock. This is a comparison length. Convection and magmatism can change actual lid thickness.
- Inherited weakness reduces effective strength by 35%. A stress-to-strength ratio of one permits mobility. Rock can also show regional deformation above 0.87. Cold, volatile-rich surfaces get a separate ice branch.
- Cold stagnant lids below 24 mW/m², hot extrusive heat pipes above 500 mW/m² with less than 55% intrusion, and squishy lids above 110 mW/m² with at least 65% intrusion take priority over rock mobility. These cutoffs are illustrative. They do not uniquely identify a real planet’s regime.

The seeded surface generator draws irregular relief, circular uplifts, warped blocks, fractures and banded atmospheres. It neither tracks individual plates nor solves a mantle flow field. Two workers update portraits as the selected state changes. The mass curve and classification remain available while textures refresh.

## A worked example of escape

[Scrub through a mini-Neptune’s first ten million years of modeled escape](https://splativerse.github.io/studies/orbis/dist/orbis.html#vplanet). The reference curve uses VPLanet’s coupled stellar and escape models. Orbis’s envelope-loss axis remains a separate sensitivity experiment. See the [input conditions and sampling method](../atlas/README.md#mini-neptune-reference-run).

## Reading the cutaway

Open the [cutaway](https://splativerse.github.io/studies/orbis/dist/orbis.html#cutaway) and move the angle to 180° to expose the complete central plane. Select a layer in the image or table to isolate it. The **Mass** column reports each layer’s own share of the body. **Edge** is the cumulative radius from the center. For layer i of mass mᵢ and assigned density ρᵢ, the outer radius fraction is

```text
rᵢ / R = (Σⱼ≤ᵢ mⱼ / ρⱼ  ÷  Σⱼ mⱼ / ρⱼ)^(1/3)
```

[Earth](https://science.nasa.gov/earth/facts/), [Europa](https://science.nasa.gov/mission/europa-clipper/mission-faq/) and [Jupiter](https://science.nasa.gov/jupiter/jupiter-facts/) motivate different distributions of metal, silicate, volatiles and gas. The [model](src/interior.js) assigns effective densities of 11, 4.5, 1.5, 1.8 and 0.45 g/cm³ to metal, silicates, volatiles, deep gas and outer gas. Dry metal defaults to 32% of the nonvolatile solids. Below 0.0001 Earth masses the solids remain mixed at 2 g/cm³. “Core” in the growth equation includes the entire solid inventory. In the diagram the metal core is only one part of it.

As gas grows from 20 to 200 Earth masses the dense component rises linearly from zero to 60% of the envelope, then stays there. This choice illustrates compression. Real transitions can be gradual and metal can mix into the gas. The model has no equation of state, pressure profile, absolute radius or prediction of phase. Colors identify materials. Trace layers can be smaller than a pixel.

## Two bodies and one remnant

[Impact remnants](https://splativerse.github.io/studies/orbis/dist/orbis.html#impact) explores hypothetical mergers of two differentiated bodies. The [Moon-forming impact](https://science.nasa.gov/moon/formation/) motivates the first example. Theia’s composition and the extent of remelting remain uncertain. A separate metal-rich impactor lets us test that possibility. The experiment assumes a single surviving body even where a grazing encounter or disruption could produce several.

1. Choose the two masses, water fractions and metal fractions of the remaining dry material.
2. Set the fraction of silicate ejected and water retained. The target keeps its core. The impactor supplies a chosen share of its metal to that core. The remaining metal and any water assigned to the mantle contribute their own volumes. Water outside the mantle occupies the outer layer. The [distribution of impactor metal](https://iopscience.iop.org/article/10.3847/PSJ/ad2ea4) depends on the actual encounter.
3. The kinetic energy per combined mass is ½ M₁ M₂ v² / (M₁ + M₂)². A chosen share heats the retained silicate. Divide this energy by its mass and compare with a nominal 1.5 MJ/kg heating and melting cost. A ratio above one cannot establish global melting. Geometry, initial temperature, vaporization and [changes in gravitational energy](https://arxiv.org/abs/1912.04936) matter. The partition sliders stay independent of speed.
4. Compare a dry-strength lid and a weakened lid at 4.5 Gyr under Earth’s incident flux. The latter assumption applies only when the mantle receives water. The weakening percentage is an experimental input. The model excludes solubility limits, circulation and long-term water loss. [Water in the mantle](https://physicstoday.aip.org/features/water-in-earths-mantle) and [the geodynamo](https://www.nature.com/articles/s43017-022-00264-1) involve distinct mechanisms. Establishing a magnetic field would require evidence for motion in a conducting fluid. Core mass alone cannot supply that evidence.

## Debris rings

[Try both sources](https://splativerse.github.io/studies/orbis/dist/orbis.html#rings). Impact remnants can supply their own silicate ejecta. Other worlds use an external satellite collision. For [tidal disruption](https://arxiv.org/abs/1609.02396), a separate passing body supplies the material. The [classical fluid Roche limit](https://leo.phys.unm.edu/~gbtaylor/astr2110/lectures/21_JupiterSaturn.pdf#page=50) in planetary radii is 2.44 (ρplanet / ρdebris)^(1/3). Mean planetary density comes from the same illustrative layer volumes. Only encounters above the surface and inside the limit qualify in this simplified model.

The fraction placed in the disk represents both capture and circularization. A disruption can leave zero bound material. The disk spans 1.1 planetary radii to the Roche guide. The bands and gaps are seeded illustrations. An assigned decay time τ leaves mass M₀ exp(−t/τ). A separate clock lets the ring form long after its planet. This is a sensitivity test for persistence. [Spreading, infall and moon formation](https://www.nationalacademies.org/read/26522/chapter/7) can make real evolution more complicated. The experiment omits orbital integration, material strength, shepherd moons and replenishment. It does not feed lost material back into the selected world.

## Reading the temperature grid

The grid groups a specimen by its exposed surface or dominant envelope and the existing seven temperature bands. A column uses the supplied temperature or the labelled equilibrium fallback. The rows keep exposed water ice separate from nitrogen and methane deposits. The liquid exposure label “Dry” simply means zero liquid cover. Partial lakes and seas keep their own rows. A deep envelope or a global ocean hides solid ground. Old recipes default to unspecified ice. Cold temperatures alone do not establish an ice inventory.

The [Frost plains example](https://splativerse.github.io/studies/orbis/dist/orbis.html#frost) uses a Pluto analogue. [New Horizons observations](https://science.nasa.gov/dwarf-planets/pluto/facts/) show water ice relief and low plains of nitrogen ice. The [radio occultation](https://science.nasa.gov/blogs/new-horizons/2015/11/13/radio-signals-from-earth-probe-plutos-atmosphere/) motivates the trace pressure of 10 microbar. The bulk percentages and terrain are illustrative. The condensation review remains visible because the study has no seasonal exchange model. [Triton](https://science.nasa.gov/neptune/moons/triton/) also has nitrogen frost. The same surface row can describe a dwarf planet or a moon without assigning orbital status.

Cells use the named specimens first and passing What if examples second. The outline follows the editable world. An empty cell indicates that the example set lacks a match.
