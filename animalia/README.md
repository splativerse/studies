# Animalia

[Open the call tracker](https://splativerse.github.io/studies/animalia/dist/animalia.html) to follow individual calls from emission to arrival.

Try **Raven echo** with **Headphones** enabled. Turn your head under **Listening path** to compare the direct call with echoes arriving from the slopes. The [head model](../acoustics/README.md#headphones) also works with the animal mixer and listener WAV exports.

Choose **After the rain** for the blackbirds from [Nature sounds](https://github.com/hummat/nature-sounds). Switch to **Forest morning** to hear them with a cuckoo, pigeon and woodpecker. Mix any of the 15 animal layers, solo a group with **S** or mute a layer with **M**. The weather from each scene stays in [Sonus](https://splativerse.github.io/studies/sonus/dist/sonus.html).

Start with **Cricket chorus** and reduce the group to one caller. Increase the timing scatter, then use the **Call log** to jump to a chirp. Try **Raven echo** to compare the first call with the returns from two slopes. **Whale at depth** sets up a longer underwater path.

The separate caller experiments include gull, wood pigeon, raven, midwife toad, whale and a synthetic cricket.

Open `dist/animalia.html` for offline use. **Save study** writes a JSON recipe with event and reflection logs. **WAV** saves the selected stereo signal. See [field notes](STUDY.md) and [shared acoustic models](../acoustics/README.md).

For development, run `npm ci`, `npm test` and `npm run build` in this directory. Run `npm start` to serve it locally.

The synthesis code and measured call data come from Matthias Humt’s [Nature sounds](https://github.com/hummat/nature-sounds). See the [MIT notice](NATURE-SOUNDS-LICENSE.txt).
