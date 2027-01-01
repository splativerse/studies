# Planet Lab and Geologist delivery goals

**Finish line.** Splativerse can request a terrain reading, see its evidence, change one supported feature and regenerate the same edited ground on demand. A separate reader can identify the change without seeing the request. Ship only the capabilities that pass. Keep unsupported traits visible with the evidence needed to revisit them.

The companion terrain-diffusion checkout tracks the detailed experiments in `research/ROADMAP.md`, training decisions in `research/traits-v1/reviews` and the run history in `RESEARCH.md`. This plan records the work that affects Studies and the consumer. Keep data, weights and training runs on Cube.

## Current position

- [x] Establish repeatable tiled accumulation and routing fixtures. Matching a single-domain calculation establishes implementation consistency. Real catchments still need independent verification.
- [x] Exercise regional edits before routing and protected fine relief after routing in the local terrain fixture. Keep the original signed ground reusable.
- [x] Compare station snow readers with a temperature rule across years. Retain the simpler baseline. Bring [90 m water and methane placement](SNOW-PLACEMENT.md) into the lab with seasonal replay, controls and numeric export.
- [ ] Validate where the material lands. A station-month observation cannot verify a 90 m map.

## Six remaining goals, in dependency order

### 1. Recover real catchments

**Next Cube run.** Trace native 90 m channel entry and exit through the 360 m routing cells. Start with the three regressions and two new path exits from the low-elevation filter trial. Keep the gauge cross-sections fixed. Compare mean elevation, the previous filter and the new traces on all 48 development systems. Record gains, losses, disputed divides and the first disagreement for each failure. Retain successful controls. The baseline matched 26 areas. The filter reached 33 with regressions. Neither result qualifies the route.

- [ ] Freeze separate connected systems, independent receiving basins, reference outlets and published areas before scoring. Withhold the answers during route selection.
- [ ] Require at least 44 of 48 fresh systems to match the basin, reach the outlet within one reference cell and recover area within 10% **on the same system**. Require zero invented ocean exits for closed controls. Keep all seven dependent recipes pending until this passes.

### 2. Establish independent evidence in parallel

- [ ] Freeze balanced provinces for the steep-area reader. Keep discovery regions in development. Collect reviewed crest and valley traces, spillways, ordinary valleys, impounded reaches, talus, fan boundaries and matched lookalikes. Record source scale, lineage, uncertainty and exclusions.
- [ ] For water snow, reserve independent regions and seasons with dated snow masks. Mask clouds and missing observations, retain bright bare rock as a control and compare against elevation alone and unchanged regional supply. Freeze the mass-to-cover conversion on development regions. Require lower mean absolute cover error than both baselines on held-out regions in each season, with uncertainty reported by region. Keep the simpler method if evidence is inconclusive.
- [ ] For methane and future materials, test supply, phase, gravity, aspect, wind reversal and dry controls separately. Record physical assumptions and leave spatial accuracy unknown without independent observations. Airless frost needs a source and loss model of its own.

### 3. Qualify readers and record every outcome

- [ ] Test the steep-area reader first on fresh provinces, two light directions and rotated grids. Compare with a direct slope calculation. Verify a clean CPU install and measure cold load, warm throughput and memory.
- [ ] Process the remaining eligible families in the fork's priority order. Finish the inventory with 25 evidence-linked recipe decisions or named blockers and 105 trait records. Include method, scope, units, confidence, evidence and next action. Distinguish measured shape from inferred process. A blocked recipe cannot qualify a reader.

### 4. Verify generation and shared boundaries

- [ ] Test interrupted folds, valleys and deposits on separate guides with unchanged and displaced controls. Review ridge endings, spacing, slope and nearby edits. Preserve the frozen generator by default.
- [ ] Resolve regional upstream and downstream ownership across the outer chart boundary. Recompute drainage, protection, deposits and one shelf contribution from the original source. Require agreement with the edited single-domain reference. Preserve the final wet mask and protected sites during fine edits.
- [ ] Give overlapping snow charts shared accumulation budgets and terrain halos. Require equal common samples across rotated seams and reversed requests, conservation within 10⁻⁶ relative error, and exact replay after derived-cache loss without new model inference.

### 5. Read, describe, edit and read again

- [ ] On a basin crossing a seam, change one phrase from worn to fresh. Require a blind reader to recover a sharper rim at fixed centre and diameter. Keep adjacent terrain outside the blend margin and neighboring IDs unchanged.
- [ ] Replay unchanged, renamed, dry-world and displaced-material controls after restart and in reverse page order. Save paired images, evidence JSON, request, timings and replay commands. Naming alone must leave terrain and IDs unchanged.

### 6. Deliver a reproducible Splativerse handoff

- [ ] Package a versioned CLI and fixture with coordinates, units, model and data provenance, revision keys, uncertainty, unknowns and fallbacks. Include Earth, generated, adjacent and unsupported inputs.
- [ ] Report cold setup, warm 65 × 65 page p50 and p95, resident and scratch bytes. Require a clean replay by the consumer. Keep scheduling, persistence, invalidation, graph identity and Ray rendering with Splativerse.

Close delivery only after at least one independently validated reader, the blind edit and the consumer replay pass. A failed experiment can settle a research decision while the associated capability remains unavailable.
