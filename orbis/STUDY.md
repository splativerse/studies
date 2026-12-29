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
