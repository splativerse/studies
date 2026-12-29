# Sonus

[Open the propagation lab](https://splativerse.github.io/studies/sonus/dist/sonus.html) to hear how distance, temperature, medium and reflecting surfaces change the same sound.

1. Select **Peeling surf** and press **Play**. Switch between **Source** and **Listener**. Change the peel angle from 15° to −15° to reverse the direction of the break.
2. Select **Canyon pulse** and open **Echo paths**. Change one slope, then the other. Watch which paths survive and how the echoes move in time.
3. Try **Ocean sweep**. Use the **Media atlas** to compare travel times. For Mars, start at a range of 8 m. At long ranges the high end can vanish.
4. Turn off **Match peaks** to hear the modeled loss. **WAV** exports the selected signal with the current matching setting. The volume slider affects playback only.

The [field notes](STUDY.md) describe the wave model. The [shared acoustics notes](../acoustics/README.md) cover the media, reflection algorithm and limitations. Animal calls live in [Animalia](../animalia/).

## Run locally

Open `dist/sonus.html` directly. For development, run `npm ci`, `npm test` and `npm run build` here. Use `npm start` for the local server and `npm run bench` to time the echo stage.

## Credits

Matthias Humt’s [Nature sounds](https://github.com/hummat/nature-sounds) provided the environmental spectral measurements and ideas for noise synthesis. See the [upstream recording credits](https://github.com/hummat/nature-sounds#references) and [MIT notice](NATURE-SOUNDS-LICENSE.txt). The **Beach** simulation at revision `8739b4b` inspired the spatial surf model.
