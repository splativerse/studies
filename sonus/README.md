# Sonus

[Open the propagation lab](https://splativerse.github.io/studies/sonus/dist/sonus.html) to hear how distance, temperature, medium and reflecting surfaces change the same sound.

Try **Short bolt**, then **In-cloud roll** with **Headphones** enabled. Both flashes fire at 0.6 s. Compare **Source** with **Listener** to hear how distance spreads the clap into a roll. Move **Strong section** from 74% to 18% to bring the loud part forward. The **Emission log** shows the first and last arrivals. Under **Listening path**, turn your head to follow the sound.

To export the same [in-cloud example](STUDY.md#one-flash-many-arrivals) locally, run this from the repository root.

```sh
./study sonus --preset "In-cloud roll" --seed 1729 --set binaural=true \
  --set yaw=0 --export audio=out/thunder-cloud.wav --json out/thunder-cloud.json
```

The **Environment mixer** opens on **After the rain**. Solo **Leaves**, add **Water plinks** and **Wind**, then turn up **Distant rain** to hear the drops blend into a wash. The menu above the faders contains the environmental layers of 14 [Nature sounds presets](https://github.com/hummat/nature-sounds/blob/44205bccec332bb572743b431343ee4be9678a98/presets.js). The matching blackbirds live in [Animalia](https://splativerse.github.io/studies/animalia/dist/animalia.html).

1. Select **Peeling surf** and press **Play**. Switch between **Source** and **Listener**. Change the peel angle from 15° to −15° to reverse the direction of the break.
2. Select **Canyon pulse** and open **Echo paths**. Change one slope, then the other. Watch which paths survive and how the echoes move in time.
3. Try **Ocean sweep**. Use the **Media atlas** to compare travel times. For Mars, start at a range of 8 m. At long ranges the high end can vanish.
4. Turn off **Match peaks** to hear the modeled loss. **WAV** exports the selected signal with the current matching setting. The volume slider affects playback only.

For planetary weather, try **Martian wind**, **Titan rain** and **Jupiter hail**. The three liquid pulses use the same 800 m path. Compare methane, ammonia and pressurized seawater while holding the source fixed.

The [field notes](STUDY.md) describe the wave model. The [shared acoustics notes](../acoustics/README.md) cover the media, reflection algorithm and limitations. Animal calls live in [Animalia](https://splativerse.github.io/studies/animalia/dist/animalia.html).

## Run locally

Open `dist/sonus.html` directly. For development, run `npm ci`, `npm test` and `npm run build` here. Use `npm start` for the local server and `npm run bench` to time the echo stage.

## Credits

Matthias Humt’s [Nature sounds](https://github.com/hummat/nature-sounds) provided the environmental spectral measurements and ideas for noise synthesis. See the [upstream recording credits](https://github.com/hummat/nature-sounds#references) and [MIT notice](NATURE-SOUNDS-LICENSE.txt). The **Beach** simulation at revision `8739b4b` inspired the spatial surf model.
