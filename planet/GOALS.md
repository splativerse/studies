# Planet Lab and Geologist delivery goals

**Finish line.** Splativerse can request a terrain reading, see its evidence, change one supported feature and regenerate the same edited ground on demand. A separate reader can identify the change without seeing the request. Ship only the capabilities that pass. Keep unsupported traits visible with the evidence needed to revisit them.

The companion terrain-diffusion checkout tracks the detailed experiments in `research/ROADMAP.md`, training decisions in `research/traits-v1/reviews` and the run history in `RESEARCH.md`. This plan records the work that affects Studies and the consumer. Keep data, weights and training runs on Cube.

## Current position

- [x] Establish repeatable tiled accumulation and routing fixtures. Matching a single-domain calculation establishes implementation consistency. Real catchments still need independent verification.
- [x] Exercise regional edits before routing and protected fine relief after routing in the local terrain fixture. Keep the original signed ground reusable.
- [x] Compare station snow readers with a temperature rule across years. Retain the simpler baseline. Bring [90 m water and methane placement](SNOW-PLACEMENT.md) into the lab with seasonal replay, controls and numeric export.
- [ ] Validate where the material lands. A station-month observation cannot verify a 90 m map.

## 2027-01-01 checkpoint

[Replay the Geologist fixture and inspect the images](GEOLOGIST.md). The terrain fork at `f771318` records the first runs in `research/DELIVERY.md` and the per-site, recipe and trait tables in `research/delivery-v1/`. See `5b5fe9d` in that fork for the international and snow replays in `research/FIELD-CHECKS.md`. The next independent data priorities are reviewed receiving basins and outlets, balanced terrain provinces and clear winter scenes with labelled bright rock.

## Six delivery goals, in dependency order

### 1. Recover real catchments

- [x] Compare mean, low filter, fixed-cell native traces and a shifted control twice on Cube. Native tracing gained ten and lost ten, tying the mean at 26/48 with higher median error. Keep the original baseline for development. The per-site table records trace disagreements where observable. Disputed divides require independent maps.
- [x] Screen [GAGES-II](https://doi.org/10.5066/P96CPHOT) and additional USGS stations on Cube. The national screen retained 24 gauges. The targeted extension found 87 stations across only 12 HUC8 units with 23 overlapping IDs. See terrain fork `c29a9f2` in `RESEARCH.md`. No scoring or release decision was made from the candidate list.
- [x] Screen [GSIM](https://doi.org/10.1594/PANGAEA.887477) beyond the US. Nine sites survived the source-tile exclusions. Keep them unscored for review. On 28 separate development charts sharing source tiles with earlier work, mean and low filters both matched 10 reported areas. The low filter lost two baseline successes. The high filter matched nine and shifted controls matched none. Retain the mean.
- [x] Cross-check [Canadian basin maps](https://open.canada.ca/data/en/dataset/0c121878-ac23-46f5-95df-eb9960753375) and calculate the capacity of the screened sources. Six Canadian stations can be held apart. The targeted US list allows two, plus at most one national-only station. Including France and Norway gives **at most 11 of 48** before outlet and receiving-system review. Keep the six Canadian contexts reserved. Seek at least 37 additional systems outside these nominations. See terrain fork `33e7015`, `research/FIELD-CHECKS.md`.
- [ ] Freeze separate connected systems, independent receiving basins, reference outlets and published areas before scoring. Withhold the answers during route selection.
- [ ] Require at least 44 of 48 fresh systems to match the basin, reach the outlet within one reference cell and recover area within 10% **on the same system**. Require zero invented ocean exits for closed controls. Keep all seven dependent recipes pending until this passes.

### 2. Establish independent evidence in parallel

- [x] Audit remaining geography. Of 210 separated candidates only 28 survived the land screen, with one in the low group. The existing gauge snapshots provided zero additional units under the current exclusion rules.
- [ ] Freeze balanced provinces for the steep-area reader. Keep discovery regions in development. Collect reviewed crest and valley traces, spillways, ordinary valleys, impounded reaches, talus, fan boundaries and matched lookalikes. Record source scale, lineage, uncertainty and exclusions.
- [x] Run [the first seasonal spatial comparison](SNOW-PLACEMENT.md#seasonal-satellite-check) and replay it on Cube. Full placement failed the spring comparison and too few winter regions were observable. Keep the rule experimental.
- [ ] For water snow, reserve independent regions and seasons with dated snow masks. Mask clouds and missing observations, retain bright bare rock as a control and compare against elevation alone and unchanged regional supply. Freeze the mass-to-cover conversion on development regions. Require lower mean absolute cover error than both baselines on held-out regions in each season, with uncertainty reported by region. Keep the simpler method if evidence is inconclusive.
- [x] Isolate methane supply, phase, gravity, aspect, wind reversal and dry controls. [Placement assumptions](SNOW-PLACEMENT.md) remain uncalibrated. Future condensables need separate phase checks. Airless frost needs its own source and loss model.

### 3. Qualify readers and record every outcome

- [x] Run three spatially blocked development fits on Cube. Two lower-relief groups regressed. Quarter-turn errors reached 18 percentage points. Undoing known rotations recovered the exact features. Keep direct slope measurement. The JS and NumPy measurements agreed on 48 development charts.
- [x] Replay all 52 discovery views in a clean CPU-only environment. The seven outputs and seed ranges agreed exactly. Startup and first read took 0.995 s, warm median 28.87 ms and p95 29.06 ms per image, peak RSS 356,588 KiB.
- [ ] Test the steep-area reader on fresh provinces, two light directions and rotated grids. Compare with a direct slope calculation.
- [x] Process the remaining eligible families in the fork's priority order. Finish the inventory with 25 evidence-linked recipe decisions or named blockers and 105 trait records. Include method, scope, units, confidence, evidence and next action. Distinguish measured shape from inferred process. One shape recipe remains developmental, the guide baseline stays in place and the other 23 are blocked.

### 4. Verify generation and shared boundaries

- [x] Verify numerical agreement for one finite synthetic routing domain with upstream and downstream charts, rotated overlap and reversed requests. Flag unresolved land exits.
- [x] Test interrupted folds, valleys and deposits on [two separate procedural guides](GEOLOGIST.md#regional-edits-across-nine-owners) with unchanged and displaced controls. The interruptions remain visibly regular. Both guides reuse the same relief texture. The frozen generator remains unchanged.
- [x] Check each crossing and balance incoming and outgoing area across nine cores in a finite survey. Both request orders matched the whole-domain reference. Rebuild downstream deposits even where the edit left raw ground unchanged.
- [ ] Resolve regional upstream and downstream ownership across the outer chart boundary. Recompute drainage, protection, deposits and one shelf contribution from the original source. Require agreement with the edited single-domain reference. Preserve the final wet mask and protected sites during fine edits.
- [x] Give overlapping snow charts registered on a finite common grid shared accumulation budgets and terrain halos. Require equal common samples across rotated seams and reversed requests, conservation within 10⁻⁶ relative error, and exact replay after derived-cache loss without new model inference.

### 5. Read, describe, edit and read again

- [x] On a basin crossing a seam, change one phrase from worn to fresh. Require a blind reader to recover a sharper rim at fixed centre and diameter. Keep adjacent terrain outside the blend margin and neighboring IDs unchanged.
- [x] Replay unchanged, renamed, dry-world and displaced-material controls after restart and in reverse page order. Save paired images, evidence JSON, request, timings and replay commands. Naming alone must leave terrain and IDs unchanged.

### 6. Deliver a reproducible Splativerse handoff

- [x] Package a versioned CLI and fixture with coordinates, units, model and data provenance, revision keys, uncertainty, unknowns and fallbacks. Include Earth, generated, adjacent and unsupported inputs.
- [x] Report cold setup, warm 65 × 65 page p50 and p95, resident and scratch bytes.
- [ ] Require a clean replay by the consumer. Keep scheduling, persistence, invalidation, graph identity and Ray rendering with Splativerse.

Close delivery only after at least one independently validated reader, the blind edit and the consumer replay pass. A failed experiment can settle a research decision while the associated capability remains unavailable.
