# Animalia field notes

## Follow a call

Each caller has an independent random stream keyed by the study seed and caller index. It selects phrases, a small pitch offset, slight changes in duration and the spacing between calls. Raising the caller count spreads the group over 30 m. A caller’s source sequence remains stable as other callers join. The geometry and resulting mix can change.

The log reports mean fundamental frequency, direct distance, emission time, predicted direct arrival and pressure loss at that frequency. Harmonics can have much greater losses. Select the emission or arrival time to move playback. Under **Echo paths**, compare return delays with the interval between calls. The echo model uses the group centre.

- In [cricket chorus](examples/cricket.json), set scatter to zero and change the call interval. The interval sets the target time between onsets. A caller always finishes its current phrase first.
- In [raven echo](examples/raven.json), turn the second face away from the listener. Look for the point at which a high-order path disappears.
- Shift the pitch by 12 semitones to double the fundamental. Changing the propagation temperature alone leaves the source pitch intact.

## What was measured?

The [call contours](src/calls.js) come from Matthias Humt’s [Nature sounds measurements](https://github.com/hummat/nature-sounds/blob/44205bccec332bb572743b431343ee4be9678a98/measure_calls.py). Each call supplies a duration, pitch and level samples, and harmonic amplitudes. The synthesizer interpolates pitch and level, integrates oscillator phase and sums harmonics below a guard band at the Nyquist limit. The cricket is a separate five-pulse oscillator near 4.6 kHz.

Original recordings credited by the upstream project include [gull](https://freesound.org/people/Sandy-Ogilvie/sounds/818829/), [raven](https://freesound.org/people/EcosuMaia/sounds/790261/), [wood pigeon](https://freesound.org/people/Garuda1982/sounds/556323/), [midwife toad](https://freesound.org/people/acclivity/sounds/13543/) and [whale](https://freesound.org/people/listeningtowhales/sounds/321497/). The build embeds the derived numeric contours only.

This first study models acoustic effects. Timing scatter, group geometry, repertory selection and pitch shifts are experimental controls. They do not estimate population size, communication intent, auditory thresholds or real source levels.

See the [shared acoustic model](../acoustics/README.md) for equations and assumptions.
