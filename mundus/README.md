# Mundus

[Open the standalone study](dist/mundus.html) · [Field notes and handoff](STUDY.md) · [Measurements](examples/measure.json)

Keep the wind fixed and change what lies beneath it. In **Mixed coast**, press **Play** and follow a front inland. Click either globe to inspect the same parcel on both. The white profiles show integrated extinction viewed from the south at a common scale. Open a cloudy site's **Atmos JSON** in [Atmos](../atmos/dist/atmos.html) for the full 96³ volume.

Drag either globe to rotate both. Uncheck **Link views** to turn just one globe over a pole, or use the tilt and longitude sliders for precise angles. Both views share the tick and selected parcel. Recheck **Link views** to align B with A, or use **Reset views** to return both to the equator at 0° longitude. **Save planet** remembers the views.

![Dry land and a mixed coast under the same wind](examples/coast.jpg)

- **Rain shadow** isolates relief. In **Surface response**, green shows ascent, red descent and blue incoming moisture.
- **Open ocean**, **Pack ice** and **Methane lakes** change the reservoir under the same circulation. Compare **Liquid currents** at 2% and 0% wind transfer.
- **Wide belts** and **Narrow jets** compare analytic forcing with a forced fluid on giant planets. Select **Wind trails**, expand **Poles and equator** and switch to the north pole. Try six jet lobes or a ring of eight storms. **Retrograde** has one reversed band.
- **Next seeded circulation** changes weather while retaining the terrain seed. **Save planet** stores the resulting controls. Each tick advances three hours. Playback interpolates the fields at thirds of a tick. Pausing or downloading returns to the displayed integer tick.

## Local commands

Run from the repository root with Node 22+ and the [Studies CLI](../cli/README.md).

```sh
npm ci --prefix atmos
npm ci --prefix mundus
npm test --prefix mundus
npm run build --prefix mundus
./study mundus --preset "Mixed coast" --seed 1729 --set tick=64 --set site=152 \
  --json out/world.json --preview out/coast.png --export picture=out/globe.png \
  --export rightSite=out/cell.json --export field=out/field.zip
./study atmos --input out/cell.json --preview out/parcel.png
./study mundus --input out/world.json --set layers=1 --preview out/lower.png
./study mundus --preset "Wide belts" --set latitude=90 --set layer=wind --preview out/pole.png
./study mundus --preset "Wide belts" --set linked=false --set latitudeB=90 --set layer=wind --preview out/polar-comparison.png
node mundus/scripts/measure.js
```

The small transparent PNG uses the right planet and the same weather renderer as the gallery. The ZIP contains physical grids, site IDs and local Atmos recipes for both sides. Generate a native upper-layer test with the [Vulkan workflow](../vulkan/ENGINE.md).

```sh
node vulkan/compare.mjs mundus --seed 1729 --js-only --out vulkan/build/mundus-js
node vulkan/compare.mjs mundus --target vulkan/build/mundus-js --out vulkan/build/mundus-gpu
node vulkan/engine.mjs mundus --seed 1729 --check
```

## Watch swell arrive in calm air

Choose **Mixed coast** and **Wind sea and swell**, then press **Compare exposed and sheltered**. This copies B's surface to A and shelters B from local wind. Both globes receive the same offshore weather. Press **Play** or jump to a tick. At site 152, try lowering **Swell input** to zero. Only the exposed side should still have waves.

![Matched coasts under the same offshore winds, with only B sheltered](examples/waves.png)

Amber indicates local wind waves and turquoise indicates incoming swell. Arrows show the net direction of swell energy. Click water to inspect a local profile. Increase **Shelf depth loss** to see how shallow water changes the outgoing power. **Hydros JSON** opens that site's local experiment in the [Swell lab](../hydros/dist/hydros.html). The [field notes](STUDY.md#wind-sea-and-swell) describe the separate regional and local scales.

```sh
./study mundus --preset "Mixed coast" --set layer=waves --set left=mixed --set shelter=100 \
  --set site=152 --preview out/waves.png --export rightSite=out/calm.json --export field=out/waves.zip
./study hydros --input out/calm.json --export report=out/swell-budget.json
```

## Fly between the clouds

![Upper streaks and the middle cloud deck on Fast jets](examples/flight.jpg)

Choose **Fast jets** or **Wide belts**, then select **Between decks** in the display menu. Press **Play** to fly at a fixed weather tick. Adjust **Look up / down**, **Openings** and **Relative height**. Lightning is optional and starts off. **Display gain** brightens the view without changing the [night limit](STUDY.md#light-and-the-descent-limit).

```sh
./study mundus --preset "Fast jets" --set layer=deck --view sky --preview out/deck.png
./study mundus --preset "Wide belts" --set altitude=-600 --set layer=deck --preview out/night.png
```

## Send a local volume to Ray

Choose a cloudy site in B and press **B · cloud splats ZIP**. In **Between decks**, the button saves the two local layers separately. Both exports use [unlit Gaussian extinction](STUDY.md#cloud-splats). The flight renderer itself still samples the reference density.

```sh
./study mundus --preset "Mixed coast" --set site=152 --export splats=out/parcel.zip
./study mundus --preset "Narrow jets" --set gaps=72 --set flight=5 --set layer=deck --export splats=out/decks.zip
```
