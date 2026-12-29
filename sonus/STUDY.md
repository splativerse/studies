# Sonus field notes

## What stays fixed?

Generate an environmental signal once, then vary the path to a listener. A seed selects a take. Changes to medium, range and reflections reuse the emitted samples. **Save study** records the parameters, version, events and echo paths. Open a [surf recipe](examples/surf.json) or [valley test](examples/valley.json) to repeat the experiment.

Choose the pulse train to measure separate arrivals, or the 70 Hz to 9.5 kHz sweep to hear frequency loss. The **Probe** slider reads the equations at one frequency. The pulse source has its own frequency control.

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

Each synthesis frame uses interpolated spectral amplitudes, seeded phases and overlapping sine windows. Wind varies over a gust cycle. Rain adds damped impacts. Thunder distributes low bursts along a crooked channel, so the near and far portions arrive at different times. No recordings or animal data ship in Sonus.

See [propagation and reflections](../acoustics/README.md) for the shared models and benchmarks.
