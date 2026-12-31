# Sonus field notes

## What stays fixed?

Generate an environmental signal once, then vary the path to a listener. A seed selects a take. Changes to medium, range and reflections reuse the emitted samples. **Save study** records the parameters, version, events and echo paths. Open a [surf recipe](examples/surf.json) or [valley test](examples/valley.json) to repeat the experiment.

Choose the pulse train to measure separate arrivals, or the 70 Hz to 9.5 kHz sweep to hear frequency loss. The **Probe** slider reads the equations at one frequency. The pulse source has its own frequency control.

## Separate the rain layers

The **Environment mixer** uses the environmental generators from [Nature sounds](https://github.com/hummat/nature-sounds/blob/44205bccec332bb572743b431343ee4be9678a98/engine.js). **After the rain** starts with wind at 45%, leaf impacts at 25% and water plinks at 22%. Humt’s leaf generator scatters short filtered noise bursts with up to two softer taps 12–45 ms later. A bed of many unresolved impacts lies underneath. Water plinks use short ringing tones. The **Distant rain** fader starts at zero in this scene. Raise it to add a broader layer of hiss and scattered impacts.

Use **In the tent**, **Under the roof** and **Summer storm** to compare surfaces. For a controlled comparison, stay in one scene, mute all but one surface and match the fader levels. The original blackbirds and other animals have a [separate mixer](https://splativerse.github.io/studies/animalia/dist/animalia.html).

## One flash, many arrivals

The [National Weather Service illustration](https://www.weather.gov/media/safety/Dr_Lightning_Guide-science.pdf#page=27) shows why the closest stretch of a lightning channel sounds first. In [the channel model](src/thunder.js), every segment emits at 0.6 s. A segment at lateral offset *x*, height *y* and forward offset *z* arrives at the listener at `0.6 + hypot(x, y, range + z) / c` seconds. Use **Source** to hear the discharge without those delays. The atlas shows the reference range. The log uses each segment’s slant distance.

| Preset, seed 1729 in 20 °C air | Nominal length | Base | Tilt | First to last direct onset |
| --- | ---: | ---: | ---: | ---: |
| Short bolt | 120 m | 0 m | 78° | 0.043 s |
| Distant thunder | 2,400 m | 0 m | 78° | 5.75 s |
| In-cloud roll | 4,600 m | 900 m | 4° | 8.40 s |

All three use a 460 m reference range. The seed chooses bends, forks, pressure pulses and scattered copies. The length sets the straight span before those bends. **Strong section** weights a region along that span. A powerful distant branch can arrive after a quiet nearby stretch. The same geometry in a faster medium compresses the roll. The finite pulse tails, energy variation and fork locations are sound design choices. The study omits return strokes and refraction.

Each segment starts with a bipolar pressure pulse. The scattered copies have rounded edges that broaden with delay. The frequency filter can leave a nonzero first sample when the waveform is cut at its arrival time. A 2 ms ramp after filtering keeps those boundaries from sounding like clicks. The ramp applies once per segment, before the ear signals split.

The environment mixer retains its separate Nature sounds storm. It samples each short segment in three intervals and uses distance and orientation to weight later claps. The mixer can start with a flash that occurred before the take. Its stereo track already contains the internal storm delays.

## Precipitation and propagation

- [Mars today](https://science.nasa.gov/mars/facts/) has little atmospheric pressure to sustain surface liquid water. The example uses wind. A saved water-rain experiment on Mars still plays.
- [Titan](https://science.nasa.gov/saturn/moons/titan/facts/) has methane rain and hydrocarbon lakes. The airborne rain uses a lower, longer tap than the water example as a sound design choice. The liquid probe puts both endpoints in pure methane.
- [Jupiter](https://science.nasa.gov/jupiter/jupiter-facts/) has no solid surface. In the [Juno team’s proposal](https://www.jpl.nasa.gov/images/pia24042-a-mushball-and-shallow-lightning-factory-illustration/), updrafts carry ice into a cold region where ammonia helps form slushy hail. The storm example ties the rate of imagined collisions to an updraft envelope. The pure ammonia probe is a separate liquid experiment.

These are synthesized interpretations. The three pulse presets isolate travel time over 800 m. The high-pressure seawater probe lets you change pressure directly without converting depth through an assumed gravity.

## Surf along a shore

The Beach simulation links a crest’s visible break to the point that emits its sound. See its `src/waves/seaState.js`, `src/waves/breakerSections.js` and `src/audio/surfAudio.js` at revision `8739b4b`. Beach solves travel over bathymetry, tracks breaking sections and moves whitewater toward the listener. Sonus reduces this to a small set of events to separate crest timing from acoustic travel time.

| Stage | Offshore distance | Lag after outer break | Sound |
| --- | ---: | ---: | --- |
| Outer bar | 96 m | 0 s | Low roar on larger crests |
| Inner bar | 43 m | 6.2 s | Main crash with a trailing bore |
| Shore break | 10 m | 11 s | Shorter, brighter burst |
| Swash | 0 m | 13.1 s | Hiss with a slower attack |

Seven positions span 96 m along each line. Each crest has a seeded height and timing offset. At lateral coordinate *x*, the model adds *x sin(angle) / 11* seconds to the emission time. The 11 m/s scale describes crest motion. Sound follows its own path from that position. Different segments can overlap at the ear. The event log uses the start of the available clip for events already in progress at time zero.

Height controls amplitude, brightness and whether a crest breaks offshore. The fixed lags, fixed stage positions and envelope shapes are approximations. This model omits the original shore solver, moving bore, underwater ear response and HRTF. The listener stays in one medium for each trial.

## Signal construction

The three `colour` tables in [spectra.js](src/spectra.js) come from Matthias Humt’s [Nature sounds model](https://github.com/hummat/nature-sounds/blob/44205bccec332bb572743b431343ee4be9678a98/model.json). Each contains ten intensity levels and 32 logarithmic frequency bands. The [analysis script](https://github.com/hummat/nature-sounds/blob/44205bccec332bb572743b431343ee4be9678a98/analyse.py) describes the measurements.

Each synthesis frame uses interpolated spectral amplitudes, seeded phases and overlapping sine windows. Wind varies over a gust cycle. Rain adds damped impacts. No recordings or animal data ship in Sonus.

See [propagation and reflections](../acoustics/README.md) for the shared models and benchmarks.
