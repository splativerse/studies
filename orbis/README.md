# Orbis

[Open the planetary atlas](https://splativerse.github.io/studies/orbis/dist/orbis.html). Select **Gas capture** and watch the ten-Earth-mass solid inventory grow. Read across for faster or slower assembly, down for longer access to gas. Press **Evolve** to advance the grid from 10,000 years to 10 billion years. The mass graph extends across the full experiment. Its vertical line shows the selected age.

Open the [Gaussian field](https://splativerse.github.io/studies/orbis/dist/orbis.html#splats). Pick a world and change the debris experiment. Rings follow the calculated inner disk and disappear when the model leaves no bound debris. [Bézier and standard Gaussian fields](../atlas/README.md#curves-and-ellipsoids)

- **Remnants** samples small solid budgets without gas. Each portrait fits its own frame.
- **Giant planets** varies the supply of gas and the time needed for an envelope to cool.
- **Envelope loss** varies incident flux and the fraction of captured gas removed after disk clearing. These are independent controls.
- In **Lid regimes** or **Ice shells**, toggle **Inherited weak zones**. The portraits use the same texture seed so differences in the shell are easier to see.

Change either grid axis to run a different experiment. Drag the large portrait to rotate it. **Save study** stores the inputs, selected cell, orientation and the numerical population. **Open** recalculates the population from the inputs. The seed controls surface texture. Growth follows the specified physical scenario.

See [field notes](STUDY.md). Open `dist/orbis.html` offline, or run `npm ci`, `npm test` and `npm run build` here.

Open the [cutaway](https://splativerse.github.io/studies/orbis/dist/orbis.html#cutaway) and click a layer to compare its mass with its radial extent. Try [Impact remnants](https://splativerse.github.io/studies/orbis/dist/orbis.html#impact) to combine two compositions, vary water retention and follow ejected rock into [debris rings](https://splativerse.github.io/studies/orbis/dist/orbis.html#rings). Compare a collision with a tidal encounter at the same disk age. Saved studies include the ring experiment, interior controls and any impact inputs.
