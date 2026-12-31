# Orbis

[Open the planetary atlas](https://splativerse.github.io/studies/orbis/dist/orbis.html). Select **Gas capture** and watch the ten-Earth-mass solid inventory grow. Read across for faster or slower assembly, down for longer access to gas. Press **Evolve** to advance the grid from 10,000 years to 10 billion years. The mass graph extends across the full experiment. Its vertical line shows the selected age.

[Temperature grid](https://splativerse.github.io/studies/orbis/dist/orbis.html#grid) groups worlds by surface or envelope. Open [Frost plains](https://splativerse.github.io/studies/orbis/dist/orbis.html#frost) to compare volatile deposits with a water-ice crust. [Preview](examples/frost.jpg)

[Planet classes](https://splativerse.github.io/studies/orbis/dist/orbis.html#classes) lets you change a world’s temperature, exposed liquids, bulk composition and mass. Compare **Ice below** with **Steam veil** to see how the same water budget can yield a Super-Earth or a Mini-Neptune. Choose **Edit in Planet classes** on any growth track or impact remnant to explore a copy. The [classification guide](STUDY.md#classification) explains the thresholds.

[What if](https://splativerse.github.io/studies/orbis/dist/orbis.html#whatif) checks 2,142 combinations of bulk composition, temperature, atmosphere and surface liquid. Try [Venus](https://splativerse.github.io/studies/orbis/dist/orbis.html#venus). Hold mass and composition, temperatures and heating, and pressure and gas. Generate the table to see which liquid requests fail. Open any row to change one input, or download all filtered cases as CSV. [Screening rules and limits](STUDY.md#what-if)

Open the [Gaussian field](https://splativerse.github.io/studies/orbis/dist/orbis.html#splats). Pick a world and change the debris experiment. Rings follow the calculated inner disk and disappear when the model leaves no bound debris. [Bézier and standard Gaussian fields](../atlas/README.md#curves-and-ellipsoids)

- **Remnants** samples small solid budgets without gas. Each portrait fits its own frame.
- **Giant planets** varies the supply of gas and the time needed for an envelope to cool.
- **Envelope loss** varies incident flux and the fraction of captured gas removed after disk clearing. These are independent controls.
- In **Lid regimes** or **Ice shells**, toggle **Inherited weak zones**. The portraits use the same texture seed so differences in the shell are easier to see.

Change either grid axis to run a different experiment. Drag the large portrait to rotate it. **Save study** stores the inputs, selected cell, orientation and the numerical population. **Open** recalculates the population from the inputs. The seed controls surface texture. Growth follows the specified physical scenario.

See [field notes](STUDY.md). Open `dist/orbis.html` offline, or run `npm ci`, `npm test` and `npm run build` here.

Open the [cutaway](https://splativerse.github.io/studies/orbis/dist/orbis.html#cutaway) and click a layer to compare its mass with its radial extent. Try [Impact remnants](https://splativerse.github.io/studies/orbis/dist/orbis.html#impact) to combine two compositions, vary water retention and follow ejected rock into [debris rings](https://splativerse.github.io/studies/orbis/dist/orbis.html#rings). Compare a collision with a tidal encounter at the same disk age. Saved studies include the ring experiment, interior controls and any impact inputs.
