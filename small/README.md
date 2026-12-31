# Small Bodies

Open [the lab](dist/small.html) directly in a browser. The local build runs offline. Start with seed 1729 and choose **Broken arcs**. Drag the image horizontally to advance time. Compare the motion at the inner and outer edges. Lower the opening angle, then switch between **Gaussian splats** and **Thin disk**. Try **Dust veil** with its steady feed turned off and advance the age.

**New seed** keeps all sliders fixed. Check **Vary shape** to set the shape sliders from the preset and current seed. While checked, every seed change also varies the proportions, clumps, ridges and impacts. Length, material, orbit and camera stay fixed. Uncheck to keep a shape recipe and try other placements. Save a study to keep manual edits too.

Try [Loose aggregate](dist/small.html#rubble) and lower **Rubble clumps** to compare the fused shape with a solid body. Drag to roll it, then tilt to 90° to look along its length. In [Ridged oblong](dist/small.html#ridges), raise **Impact count** from zero to two to cut through the crest. Compare [Battered remnant](dist/small.html#craters) at different wear settings.

![Ridged oblong, battered remnant and loose aggregate. Each row shows the initial view, a tilted view and an end view at seed 1729, then a second example at seed 44261](examples/relief.jpg)

[Ring controls](examples/ice-bands.jpg) · [Comet controls](examples/comet.jpg) · [Model and comparison](STUDY.md)

![Seed 1729. Ice bands, dust veil, broken arcs, carbon rubble, stony asteroid, metal fragment, large asteroid, active comet, Oort cloud and visitor in reading order](examples/portraits.jpg)

Choose **Oort cloud** and move Position from 100% toward zero. The same nucleus approaches the Sun and grows a tail. Vary the ice fraction or change the orbit to a flyby. The asteroid controls span one metre to a thousand kilometres. Portraits fit the frame independently. Compare the displayed lengths.

**Save study** stores inputs, seed and view. **Open** restores them. **Export field** always writes the ring Gaussians, even in the thin disk view. The solid body portraits have no field export yet.

From the repository root run `npm ci --prefix small`, `npm test --prefix small` and `npm run build --prefix small`. Run `node small/measure.js` for a CPU projection check. The build shares the atlas tools and the Orbis debris budget.
