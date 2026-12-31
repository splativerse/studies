# How the listener signal is calculated

[Sonus](https://splativerse.github.io/studies/sonus/dist/sonus.html) and [Animalia](https://splativerse.github.io/studies/animalia/dist/animalia.html) share this propagation code and interface. Each study has its own source generator, measurements and standalone build.

## Nature sounds mixers

The studies adapt [Matthias Humt’s engine](https://github.com/hummat/nature-sounds/blob/44205bccec332bb572743b431343ee4be9678a98/engine.js) and [scene settings](https://github.com/hummat/nature-sounds/blob/44205bccec332bb572743b431343ee4be9678a98/presets.js) at revision `44205bc` under the [MIT license](../sonus/NATURE-SOUNDS-LICENSE.txt). Sonus includes the 15 environmental layers and Animalia the 15 layers from the animal group, including cowbells. Each study lists scenes with at least one of its layers. The original browser’s random scene sequencer is omitted.

[mixer.js](mixer.js) renders one seeded stream per layer at 48 kHz. A low-pass filter precedes conversion to 24 kHz. The worker retains one stereo take per layer and applies the fader gains after synthesis. Mute and solo use bit masks in layer order. Level changes preserve the underlying performance. The original engine draws from shared randomness and runs continuously, so the 12-second takes differ from a live session.

The stereo mix preserves the generators’ own sense of space. Both channels traverse the same additional path independently. In the emission log, each environmental layer spans the take. Animalia logs scheduled calls. Representative frequencies are estimates. The other signal sources keep their separate point-source geometry.

## Direct sound

For an event at range *r* in metres, travel time is *r / c* and wavelength is *c / f*. With pressure referenced to 1 m, direct loss in decibels is

```text
20 log10(r) + (r − 1) α(f)
```

Here *c* is sound speed and *α* is absorption in dB/m. Each source has its own distance, delay rounded to the nearest sample, frequency filter and stereo pan. [render.js](render.js) processes 1,024-sample sine-windowed frames at 24 kHz with 50% overlap. The filter uses a real, even frequency response. This approximates attenuation without a full dispersive phase model. Short impulses may smear within a frame.

The two spectrograms use the same time and frequency axes and a common level scale. Peak matching can add up to 100 dB to the listener signal for comparison. The displayed gain also applies to the lower spectrogram and listener WAV. Turn matching off to compare pressure levels. A common headroom factor prevents clipping. Levels are relative digital values. A source in another medium represents the same reference signal generated within that medium. No sound crosses an air–water boundary.

## Headphones

**Headphones** applies a [spherical head model](head.js) to the listener signal, spectrogram and WAV. The source remains available for comparison. The default is ordinary stereo. Both studies save the toggle, head turn and radius. Older recipes open with headphones off.

For a source on the right, the left ear hears it later and with less treble. A positive head turn rotates the listener to the right. For each direction, project its unit vector onto the rotated right axis to obtain *u*. The [Woodworth approximation](https://web.pa.msu.edu/acoustics/woodworth.pdf) gives a delay of `radius × (asin(abs(u)) + abs(u)) / 343` seconds for the far ear, or about 0.66 ms directly to the side at the default 88 mm radius. The first ear retains the logged arrival time. The monitor uses air at 343 m/s even when the signal travelled through another medium.

The far ear combines an attenuated direct copy with a one-pole low-pass signal, then interpolates between adjacent samples for fractional delay. The shelf setting reaches −17 dB at full lateral incidence. This is an illustrative [head shadow](https://www.ece.ucdavis.edu/cipic/wp-content/uploads/sites/12/2015/04/cipic_Brown1997Efficient3dHRTFModels.pdf). Individual ear shapes, front–back discrimination and head tracking are outside the model.

Point sources use their own positions. Existing stereo mixes feed virtual speakers at ±30°. Echoes read the unshadowed sum and use the direction of the last bounce, so turning your head changes the sound at each ear without changing the reflection geometry.

## Media

| Medium | Speed and losses |
| --- | --- |
| Earth air | [Ideal-gas speed](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/role-of-the-mach-number/) with a dry-air gas constant. [ISO 9613-1](https://www.iso.org/standard/17426.html) absorption uses temperature, relative humidity and pressure. The humidity correction applies only to loss. |
| Seawater | [Mackenzie speed](https://resource.npl.co.uk/acoustics/techguides/soundseawater/underlying-phys.html) varies with temperature, salinity and depth. [Ainslie–McColm absorption](https://resource.npl.co.uk/acoustics/techguides/seaabsorption/) includes pH. Treat the lowest frequencies below 100 Hz as extrapolations. |
| Mars | [Maurice et al. (2022)](https://www.nature.com/articles/s41586-022-04679-0) observed a speed difference near 240 Hz. The model splits the spectrum there and scales 240 and 250 m/s by the square root of temperature relative to 220 K. Three measured attenuation bands are represented at 4.5, 8.5 and 13 kHz. Loss below 4.5 kHz is an illustrative linear extrapolation to zero. |
| Titan and Jupiter | Ideal gas at 27.5 and 2.3 g/mol respectively, with heat capacity ratio 1.4. Temperatures represent a Titan surface or a Jovian cloud layer. The 5 dB/km default loss at 1 kHz is illustrative. |
| Methane and ammonia | Fits to CoolProp’s pure-liquid sound speeds for [methane](https://coolprop.org/fluid_properties/fluids/Methane.html) and [ammonia](https://coolprop.org/fluid_properties/fluids/Ammonia.html). Pressure is absolute. |
| High-pressure seawater | Fit to [TEOS-10](https://www.teos-10.org/pubs/gsw/v3_04/html/gsw_sound_speed_t_exact.html) using in-situ temperature, absolute salinity in g/kg and sea pressure in MPa above one standard atmosphere. |
| Custom gas | Ideal gas with editable molar mass and heat capacity ratio. Loss grows with frequency squared from a user-selected 1 kHz value. No phase equilibrium or molecular relaxation is inferred. |
| Rock | Longitudinal speed is the square root of P-wave modulus divided by density. Amplitude follows the [constant-Q approximation](https://pubs.usgs.gov/of/1994/0618/report.pdf) exp(−πft/Q). No shear waves or mode conversion. |
| Vacuum | The listener receives silence. A missing arrival is different from a zero travel time. |

[fit_liquids.py](fit_liquids.py) regenerates [the coefficients](liquids.js) from the Python packages listed in its header. On a separate grid of 22 samples per axis, maximum differences from the reference equations were 0.016 m/s for methane, 0.024 m/s for ammonia and 0.038 m/s for seawater, rounded up. These figures measure fit error only. The browser limits the controls to the fitted ranges. All three fits start with zero absorption to isolate travel time. Set an assumed loss at 1 kHz to test quadratic frequency dependence. No interface, phase transition or dissolved gas model is implied.

Each trial uses a stationary homogeneous medium. The models omit wind advection, gradients, diffraction, moving observers, Doppler shifts and absolute transducer calibration.

## Echo paths

[echo.js](echo.js) uses a two-dimensional version of the [image-source method](https://www.umiacs.umd.edu/~ramani/cmsc828d_audio/AllenBerkley79.pdf). Trace the source and receiver in a slice through two planar surfaces. The gap for each face is the smaller of the two perpendicular endpoint clearances. Positive angles open the gap toward the listener. Each surface can tilt independently. A horizontal cut can represent walls and a vertical cut can represent terrain. The stereo pan treats this slice as horizontal.

Reflect the source across successive faces, then trace from the receiver back through the images. Discard paths that fail to intersect the faces in order or leave the region between them. Two planes and four orders give at most eight returns. For a single parallel wall 20 m away and a direct range of 30 m, the path is 50 m. Its 20 m excess adds about 58 ms in 20 °C air.

Each return reads the direct mix once. Gain includes the direct-to-reflected path-length ratio, the pressure reflection factor per bounce and low-band absorption over the extra distance. A one-pole filter approximates extra high-frequency loss at 4 kHz. The path table lists the surface contribution to treble loss. A centre-source approximation keeps this stage independent of the number of emitters. Echo timing uses the 1 kHz speed even for Mars. This is an early-reflection model with no late diffuse tail.

## Cost and validation

The worker caches one source and one direct field. Adjusting the surfaces rebuilds the echoes and displays. Playback reads prepared stereo buffers. The default take contains 12 seconds of source audio plus the time needed for arrivals.

Run `npm run bench` in Sonus for a local comparison. On one Linux development machine with Node 26, median echo-stage times over 11 runs after two warmups were 1.52 ms for one wall, 5.05 ms for eight parallel-wall returns and 3.34 ms for five sloped returns. These results exclude synthesis, direct propagation, plotting, audio hardware and browser scheduling. The [benchmark](../sonus/scripts/bench.js) uses 12 seconds of stereo input at 24 kHz.

[Tests](checks.js) compare analytical and measured timing, pitch, attenuation, image geometry, silence, export layout and seeded replay. These checks test the implementation. Field recordings would still be needed to calibrate a specific site.
