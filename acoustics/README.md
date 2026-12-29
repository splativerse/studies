# How the listener signal is calculated

[Sonus](../sonus/) and [Animalia](../animalia/) share this propagation code and interface. Each study has its own source generator, measurements and standalone build.

## Direct sound

For an event at range *r* in metres, travel time is *r / c* and wavelength is *c / f*. With pressure referenced to 1 m, direct loss in decibels is

```text
20 log10(r) + (r − 1) α(f)
```

Here *c* is sound speed and *α* is absorption in dB/m. Each source has its own distance, delay rounded to the nearest sample, frequency filter and stereo pan. [render.js](render.js) processes 1,024-sample sine-windowed frames at 24 kHz with 50% overlap. The filter uses a real, even frequency response. This approximates attenuation without a full dispersive phase model. Short impulses may smear within a frame.

The two spectrograms use the same time and frequency axes and a common level scale. Peak matching can add up to 100 dB to the listener signal for comparison. The displayed gain also applies to the lower spectrogram and listener WAV. Turn matching off to compare pressure levels. A common headroom factor prevents clipping. Levels are relative digital values. A source in another medium represents the same reference signal generated within that medium. No sound crosses an air–water boundary.

## Media

| Medium | Speed and losses |
| --- | --- |
| Earth air | [Ideal-gas speed](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/role-of-the-mach-number/) with a dry-air gas constant. [ISO 9613-1](https://www.iso.org/standard/17426.html) absorption uses temperature, relative humidity and pressure. The humidity correction applies only to loss. |
| Seawater | [Mackenzie speed](https://resource.npl.co.uk/acoustics/techguides/soundseawater/underlying-phys.html) varies with temperature, salinity and depth. [Ainslie–McColm absorption](https://resource.npl.co.uk/acoustics/techguides/seaabsorption/) includes pH. Treat the lowest frequencies below 100 Hz as extrapolations. |
| Mars | [Maurice et al. (2022)](https://www.nature.com/articles/s41586-022-04679-0) observed a speed difference near 240 Hz. The model splits the spectrum there and scales 240 and 250 m/s by the square root of temperature relative to 220 K. Three measured attenuation bands are represented at 4.5, 8.5 and 13 kHz. Loss below 4.5 kHz is an illustrative linear extrapolation to zero. |
| Custom gas | Ideal gas with editable molar mass and heat capacity ratio. Loss grows with frequency squared from a user-selected 1 kHz value. No phase equilibrium or molecular relaxation is inferred. |
| Rock | Longitudinal speed is the square root of P-wave modulus divided by density. Amplitude follows the [constant-Q approximation](https://pubs.usgs.gov/of/1994/0618/report.pdf) exp(−πft/Q). No shear waves or mode conversion. |
| Vacuum | The listener receives silence. A missing arrival is different from a zero travel time. |

Each trial uses a stationary homogeneous medium. The models omit wind advection, gradients, diffraction, moving observers, Doppler shifts and absolute transducer calibration.

## Echo paths

[echo.js](echo.js) uses a two-dimensional version of the [image-source method](https://www.umiacs.umd.edu/~ramani/cmsc828d_audio/AllenBerkley79.pdf). Trace the source and receiver in a slice through two planar surfaces. The gap for each face is the smaller of the two perpendicular endpoint clearances. Positive angles open the gap toward the listener. Each surface can tilt independently. A horizontal cut can represent walls and a vertical cut can represent terrain. The stereo pan treats this slice as horizontal.

Reflect the source across successive faces, then trace from the receiver back through the images. Discard paths that fail to intersect the faces in order or leave the region between them. Two planes and four orders give at most eight returns. For a single parallel wall 20 m away and a direct range of 30 m, the path is 50 m. Its 20 m excess adds about 58 ms in 20 °C air.

Each return reads the direct mix once. Gain includes the direct-to-reflected path-length ratio, the pressure reflection factor per bounce and low-band absorption over the extra distance. A one-pole filter approximates extra high-frequency loss at 4 kHz. The path table lists the surface contribution to treble loss. A centre-source approximation keeps this stage independent of the number of emitters. Echo timing uses the 1 kHz speed even for Mars. This is an early-reflection model with no late diffuse tail.

## Cost and validation

The worker caches one source and one direct field. Adjusting the surfaces rebuilds the echoes and displays. Playback reads prepared stereo buffers. The default take contains 12 seconds of source audio plus the time needed for arrivals.

Run `npm run bench` in Sonus for a local comparison. On one Linux development machine with Node 26, median echo-stage times over 11 runs after two warmups were 1.52 ms for one wall, 5.05 ms for eight parallel-wall returns and 3.34 ms for five sloped returns. These results exclude synthesis, direct propagation, plotting, audio hardware and browser scheduling. The [benchmark](../sonus/scripts/bench.js) uses 12 seconds of stereo input at 24 kHz.

[Tests](checks.js) compare analytical and measured timing, pitch, attenuation, image geometry, silence, export layout and seeded replay. These checks test the implementation. Field recordings would still be needed to calibrate a specific site.
