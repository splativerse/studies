# Geologist replay for Splativerse

The two JavaScript tools below run independently of the engine, GPU and diffusion weights. They measure relief on supplied elevations and test a single editable basin on generated terrain. The learned hillshade reader remains experimental. Only direct geometry is offered here. See the [delivery goals](GOALS.md) for the remaining evidence.

## Independent evidence review

**Use direct terrain measurements and preserve unknowns.** The terrain fork's [evidence review](https://github.com/splativerse/terrain-diffusion/blob/main/research/ATLAS-REVIEW.md) records the January 2027 checks. Browse the [research figures](https://github.com/splativerse/terrain-diffusion/blob/main/research/FIGURES.md) for the comparisons and controls. No learned result was promoted.

In the [Córdoba follow-up](https://github.com/splativerse/terrain-diffusion/blob/main/research/CORDOBA-DEM.md), both mapped streams crossed lower ground than their displaced copies at 90 and 180 m. The soil outlines and flow directions left fan origins and feeder channels unresolved. Keep that entire area in development.

| Evidence | What Planet Lab can use | Limit |
| --- | --- | --- |
| Animas deposit polygons | 90 m as a working scale for larger deposit outlines. Across four grid offsets, 51 fans and 13 talus deposits retained measurable interiors. At 180 m only eight and one remained. | One survey inside the reader exclusion buffer. Keep material, transport and feeder identity unknown without independent records. |
| GNIS and survey marks | Candidate feature names for review | A point cannot establish a summit, crest or valley trace. |
| Canadian river network | Use upstream inputs across tile boundaries. A single mapped path grew from 95 to 400 downstream junctions when adjoining maps were included. | All six sites touched uncertain edges. An endpoint alone cannot supply a receiving level or authorize sediment transfer. |
| Province polygons and polar stereo metadata | Use province overlap to screen candidate geography. Continue measuring slope from elevations and declared sample spacing. | No complete 92.16 km square in the retrieved 2025 strip footprints at 103 candidate sites. Two searches hit the page cap. The broader archive remains untested. |

## Change one rim

| Worn | Fresh | Extreme wear |
| --- | --- | --- |
| ![Moderately worn rim](examples/rim-v1/worn.png) | ![Fresh narrow rim](examples/rim-v1/fresh.png) | ![Broad apron after heavy wear](examples/rim-v1/extreme.png) |
| Width 2.80 km | Width 1.16 km | Diameter check failed |

These are hillshades of the actual [fixture](scripts/geologist.js). The PNGs crop the horizontal margins to display both axes at the same scale. Measurements use the raw grids. [Reference evidence and request](examples/rim-v1/evidence.json) include the failed control.

Run from the Studies root on little-endian Node 26. The fixture uses the existing Atmos PNG writer. The direct elevation CLI below needs only Node.

```sh
npm ci --prefix atmos
node planet/scripts/geologist.js --out out/first
node planet/scripts/geologist.js --out out/restarted --reverse
diff -r -x timings.json out/first out/restarted
cmp planet/examples/rim-v1/evidence.json out/first/evidence.json
node planet/scripts/geologist.js --read out/first/fresh.f32 --dx 136.45507690867268 --dy 96.48831020945434
node --test --test-isolation=none planet/test/geologist.test.js planet/test/registered.test.js planet/test/snow-survey.test.js
```

**Request.** Import `survey({phrase:'worn rim',seed:1,radiusM:1737400})` from the fixture. Change just the phrase to `fresh rim`. The fixed host is 5,000 m above datum. The [impact generator](src/impacts.js) uses 65% local wear and 32.5% post-impact weathering for worn, zero for fresh. The maximum-wear diagnostic uses 100% for both. Seed 4 and radius 2,100,000 m provide the second scale in tests. This fixture requires one complete isolated event. Unsupported phrases or incompatible footprints throw.

**Coordinates and keys.** Body +Y is north, +Z longitude zero and +X east. The fixture rotates a tangent cube into the event frame. At the centre the cube direction (1,1,0) normalized maps to the event up vector. Across the seam, increasing unfolded x runs from the +Y face to +X along the event's along axis. Increasing y follows cube +Z along the across axis. The frame rows are along, across, up. Each face has 20,000 intervals. The raw grid is 257² float32 metres in row-major order, x fastest. The reader uses the centre pitches in metres as a local approximation. Sixteen 65² pages independently sample 64 intervals per side. Shared elevations and loose-material deltas must match exactly.

The fixture key hashes the version, seed, radius, face resolution, phrase, dry flag and extreme control. Names are presentation only. Catalogue entries contain seed, event ID, centre and support radius. The nominal rim diameter is separate from support. Real deployments also need the base digest, edit content, model and algorithm revisions, footprint and graph owner. Splativerse owns identity, cache validation and eviction, scheduling and placement. Ray owns rendering, lighting and LOD.

**Independent reading.** [The geometric reader](src/rim-reader.js) receives only raster values, size and pitches. It estimates the depression centre from the height deficit, then measures the median crest diameter and width at half crest height along 64 spokes. A flat, open or insufficiently supported basin yields `unknown`. The comparison requires centre drift below one pixel, diameter ratio within 10% of unity and at least 25% narrowing. The tests also check diameter against the original event and require unchanged terrain outside the blend. The displaced loose-material centroid moved from about 1 to 61 pixels away while the height reading stayed fixed. Renaming or switching this high, dry site to an airless surface leaves the heights unchanged.

The nominal diameter stayed 11.09 km. The moderate and fresh reads were 11.96 and 11.19 km. The extreme trial came first and measured 13.89 km because the broad outer shoulder dominated. We reduced wear for the positive example after seeing this failure. This demonstrates replay and a controlled geometric contrast. Independent readers still need held-out terrain, varied hosts and geological labels. The reader cannot infer origin or age.

**Cost.** In a fresh local copy on Node 26.14, setup through the first page took 14.03 ms after module import. Across 96 warm pages after 16 warmups, p50 was 2.72 ms and p95 was 3.97 ms. The two page arrays use 33,800 bytes of temporary storage. Two assembled grids use 528,392 bytes per case. Process RSS at the timing sample was 76,926,976 bytes including Node and libraries. These array counts exclude transient JavaScript objects and model internals. `timings.json` stays separate from deterministic output.

### Independent consumer replay

On 2027-01-01 Splativerse independently ran the [commands above](#change-one-rim) at Studies `ccf47b7` on Node 26.14.0. The forward and reverse runs produced byte-identical terrain, images and evidence excluding timings. Both evidence files matched the committed reference. The worn rim measured 2,798 m wide and the fresh rim 1,158 m. Extreme wear failed the diameter check as expected. All 12 regression tests passed. This verifies the standalone handoff. Engine integration and rendering remain untested.

## Measure Earth or generated elevations

```sh
node planet/scripts/read-ground.mjs chart.f32 adjacent.f32
```

Supply one or more complete 512 × 512 float32 little-endian grids in metres at 90 m pitch. Rows progress south, columns east. Convert missing samples to NaN. Wrong length or nonfinite samples yield `unknown`. A raw buffer cannot verify its own pitch, datum, missing-value sentinel or provenance. The caller must check those. A rim crop has a different size and pitch.

[Ground geometry v1](scripts/read-ground.mjs) reports the input SHA-256, P95 minus P5 relief and fraction above 12° slope. It first averages each 4 × 4 block to 360 m. Gradients are centred inside and one-sided at the crop perimeter. A 46.08 km window is the support of each statistic. A caller needs shared halos for a continuous slope map. Scratch for the downsampled grid is 131,072 bytes.

On Cube, the central crops of 48 development GLO-90 charts matched the separate NumPy implementation exactly for both quantities. Reproduce with the terrain fork at `6f9744c`, `research/ground_check.py` and the same CLI. The fork's `research/DELIVERY.md` records the input lineage and checks. Numerical agreement gives no estimate of survey accuracy. Never infer a process, water history or snow footprint from these two measurements.

## Registered surveys

[Registered charts](src/registered-grid.js) cover one finite square 90 m survey. Each gives the first sample's integer `east,south` offset, `width,height` and clockwise quarter turns `turn` in 0…3. Flat arrays follow local row order. Incomplete coverage or inconsistent duplicates fail. Independent projections must first be registered on agreed ground.

- [Regional routing](scripts/diffusion/registered.js) accepts unmodified signed `groundM`, the agreed `referenceM`, a fan seed and a displacement function in metres of canonical grid x and y. Assemble the full survey including upstream and downstream charts. Apply displacement once before routing, then rebuild streams and protected fans. Apply one 20% shelf contribution using the 30 m soft limit. Recompute sign and contact. The test uses zero reference. A land exit at the survey perimeter marks its upstream samples unresolved. External inflows and downstream ownership beyond that domain require a wider survey. The [test](test/registered.test.js) includes folds, valleys and deposits, unchanged and displaced controls and reversed charts. It checks numerical agreement on one synthetic guide. The following comparison adds two generated guides. Independent geological review remains open.
- [Snow placement](SNOW-PLACEMENT.md) consumes final heights and wet masks on that same registered grid. Keep the forcing in common axes. Request rotated pages after the budgets have been shared.

## Regional edits across nine owners

![Two plate coasts before and after three edits, repeated with a 2.88 km displacement](examples/region-edits.png)

Read each row from left to right as **original, interrupted fold, valley, deposit**. The first pair uses seed 704 on a 6,371 km body. The second pair uses seed 9354 on a 4,600 km body. Each second row moves the edit 2.88 km east. North is up. Blue indicates wet samples, with the bed shaded through the water. All panels use the same light and fourfold slope exaggeration.

The [fixture](scripts/check-regions.js) selects the first equatorial coastline east of longitude zero on two separate Snow line plate guides. The sites lie at 38.924783° E and 3.952602° E. Both use 80% procedural detail from the lab's shared cached relief. These are two generated landscapes with one shared detail source. No diffusion weights or new predictions enter the test. With detail disabled the smooth shores exposed a regular comb of islands. Restoring the lab setting broke up the shore, but the simultaneous gaps and evenly spaced ridges are still conspicuous on seed 704. Treat this as a stress test for editing and routing. Stagger the terminations before considering the shape a natural analogue.

Each 257² survey uses signed ground at 90 m pitch in a fixed tangent frame. Nine disjoint cores own the samples. Their input charts overlap by eight samples on each side and alternate orientation by a quarter turn. [Ownership](scripts/diffusion/ownership.js) accounts for every positive-area crossing using the upstream and downstream sample indices in the common frame. Each owner balances local land plus incoming area against outgoing area, ocean drainage and unresolved exits. A river can reenter a core. Crossing totals count every traversal.

Each edit starts from the original ground. A 150 m fold, an 80 m incision and a 35 m deposit are separate cases. Route once across the complete survey and apply one protected 20% shelf blend toward zero. Compare every raw height, receiver, contributing area, spill elevation, mouth, fan weight, stream, final height, wet sign and contact against the same algorithms run directly on a flat array. The outer two rows and columns of the **raw displacement** remain zero. The 13-row interruption is also unchanged. Centred finite differences measure the maximum grade of the displacement alone. Rising zero crossings on a line 1.8 km south of centre recovered the requested fold spacing within 2 m when rounded to metres.

| Seed | Edit at centre | Changed receivers | Changed wet samples | Changed shelf heights at unchanged raw samples | Max grade added |
| --- | --- | ---: | ---: | ---: | ---: |
| 704 | Fold, 3.6 km | 14,987 | 5,103 | 4,817 | 0.258 |
| 704 | Valley | 4,258 | 1,358 | 4,465 | 0.070 |
| 704 | Deposit | 2,143 | 681 | 4,491 | 0.019 |
| 9354 | Fold, 5.4 km | 12,616 | 3,538 | 1,103 | 0.168 |
| 9354 | Valley | 2,631 | 1,672 | 2,288 | 0.070 |
| 9354 | Deposit | 1,281 | 708 | 793 | 0.019 |

**Cache consequence.** For seed 704 the fold increased incoming area across the centre core's boundary from 19.89 to 43.55 km². Keep the source reusable. Refresh downstream deposits, contact and provider fields even where raw elevations stayed fixed. Agreement is exact inside the supplied survey. The outer land exits still carried 20.95 km² in this case. Unknown inflows from beyond the survey and the final destination of those exits need additional terrain or an external boundary contract. The eight-sample halos alone cannot supply that information.

Run the following from the Studies root with the Planet Lab and Atmos dependencies installed. Each run writes the sheet and a JSON report with the field digest, crossing count and area balance by owner. The Cube runs on Node 26.15.0 replayed byte for byte.

```sh
node planet/scripts/check-regions.js out/first-region
node planet/scripts/check-regions.js out/reverse-region --reverse
diff -r out/first-region out/reverse-region
node --test --test-isolation=none planet/test/registered.test.js planet/test/ownership.test.js
```

### Boundary transfers from a larger survey

Use [surveyBoundary](scripts/diffusion/ownership.js) with a complete edited parent region, its core rectangles and the subset of owner IDs being requested. Every transfer uses the parent raster's indices and contributing area in m². Incoming links supply the local receiver cells. Outgoing links identify the immediate neighbour, terminal sample, terminal owner and whether the downstream destination remains unresolved. Keep every crossing when a path reenters. Internal transfers between requested owners stay local.

The [boundary test](test/boundary.test.js) rebuilds area on a 129² window using only its own land, its portion of the parent's receiver graph and incoming transfers. A diversion upstream of the window reduces the central contributing area without changing any local raw height. Dropping incoming transfers reduces it again. On both seeds every local accumulation agrees exactly with the 257² reference, including after reversed requests. The sea case changes fan weights. The land case keeps the exit unknown. Missing parent coverage fails the solve.

**Ownership decision, 2027-01-01.** Planet owns inflow and downstream destinations through a shared parent watershed solve. Neighbouring requests must reference one immutable drainage revision keyed by body, contributing terrain revisions, geological edits and routing parameters. Extend the parent when upstream or downstream coverage is incomplete. Until then, report unknown transfers as unresolved. Never assume zero inflow or an ocean exit. Weather and runoff have separate revisions.

Rebuild routes, deposits and protection after regional edits, starting from pre-deposit ground and applying the shelf once. Fine detail comes afterwards and must preserve wet signs, quiet deposits, established channels and protected fans. The finite parent tests above verify the transfer arithmetic. The engine still needs to supply the shared parent and manage its lifetime.

### Staggered ridge endings

[Compare the staggered sheet](examples/region-staggered.png) with the original above. The optional fixture varies the gap along strike using the land seed. At 704 the adjacent ridges end at different latitudes, although their parallel sides remain conspicuous. Both displaced controls preserved the outer slope stencil. Measured intervals remained within 2 m of 3.6 and 5.4 km after rounding. Maximum added grade stayed at 0.258 for seed 704 and fell from 0.168 to 0.159 for seed 9354. Reversing request order reproduced the report and sheet byte for byte on Cube. The original fixture remains the default and the browser generator is unchanged.

```sh
node --test --test-isolation=none planet/test/boundary.test.js
node planet/scripts/check-regions.js out/staggered --staggered
node planet/scripts/check-regions.js out/staggered-reverse --staggered --reverse
diff -r out/staggered out/staggered-reverse
```

## Inherited channels and dry deposits

The [history fixture](scripts/inherited.js) separates three decisions on one 97 × 97 survey at 90 m. The inherited cut belongs to the ground. Stream delivery changes how far the original rock release travels. Present runoff is an independent input. Run `node --test --test-isolation=none planet/test/inherited.test.js` from the repository root.

For seeds 704 and 9354, a cross-section through the dry chute recovered more than 75 m of relief versus zero without the cut. Switching on 1 mm/day of effective runoff produced flow along the cut and left the heights and feature ID identical. A dry world can still have a potential drainage graph. Its active discharge is zero.

A 10,000 kg dry release stopped by row 72. Stream delivery exported 73 kg through the far edge at row 96. Eight simulated impact passes converted 7,224 and 7,030 kg respectively to fines in place. The zero-release case deposited nothing. Every row's coarse and fine mass together remained unchanged by fragmentation. Two overlapping chart layouts split through the chute and deposit, with both request orders matching the whole survey exactly.

These are prescribed transport and fragmentation rules for testing data flow. The parent owns the path and the mass ledger. This fixture cannot establish a real deposit's origin, infer a past climate or calibrate impact rates.
