# Animalia

[Open the call tracker](https://splativerse.github.io/studies/animalia/dist/animalia.html) to follow individual calls from emission to arrival.

Start with **Cricket chorus** and reduce the group to one caller. Increase the timing scatter, then use the **Call log** to jump to a chirp. Try **Raven echo** to compare the first call with the returns from two slopes. **Whale at depth** sets up a longer underwater path.

The study includes gull, wood pigeon, raven, midwife toad, whale and a synthetic cricket. It focuses on timing and propagation. [Sonus](../sonus/) contains the environmental signals.

Open `dist/animalia.html` for offline use. **Save study** writes a JSON recipe with event and reflection logs. **WAV** saves the selected stereo signal. See [field notes](STUDY.md) and [shared acoustic models](../acoustics/README.md).

For development, run `npm ci`, `npm test` and `npm run build` in this directory. Run `npm start` to serve it locally.

The measured call data come from Matthias Humt’s [Nature sounds](https://github.com/hummat/nature-sounds). See the [MIT notice](NATURE-SOUNDS-LICENSE.txt).
