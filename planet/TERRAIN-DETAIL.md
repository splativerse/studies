# Terrain edits across tile boundaries

This JavaScript fixture tests a proposed Geologist handoff. Planet Lab's browser, the Rust provider and Ray retain their existing behaviour. Only a change to the guide or generative recipe should request a new prediction. Both edits below reuse cached ground.

Run from the Studies root with Node.js 22+.

```sh
node planet/scripts/check-detail.js
node --test --test-isolation=none planet/test/terrain-detail.test.js
```

The portable cases place the bundled signed coast at two orientations. One crosses the +Y to +X cube edge, where the edge index reverses and swaps axes. To exercise actual adjacent predictions, pass the complete set of overlapping raw float32 fields for a site. Each must have a same-stem JSON sidecar with its SHA-256 and guide. Supply pre-deposit fields only. A packed survey with the shelf already applied cannot serve as this input.

```sh
node planet/scripts/check-detail.js wash /path/to/wash/fields/*.f32
node planet/scripts/check-detail.js sterile /path/to/sterile/fields/*.f32
```

Use directories containing only the selected 1024² charts. The wash centre is 35.75657858°, −68.01558495° on 704/p2. The sterile coast is −5.6371012°, 67.4764364° on 9354/p6. Local data stays outside the repository.

## Regional revision

1. Agree on signed metres. For body up (+Y north, +Z at zero longitude, east +X), dot against each chart's east, north and centre rows to get x, y, z. Reject z ≤ 0. Bilinear pixel coordinates are `511.5 + atan2((x, -y), z) * radiusM / 90`. The fixture normalizes a smooth 128-pixel edge weighting over a fixed set of charts in digest order. Missing coverage is an error. This is one test policy for agreement. The engine owns chart selection and identity.
2. Apply the [belt](scripts/terrain-detail.js) once to those pre-deposit heights. Its body-fixed frame, spacing, bearing, amplitude, seed and radius enter the regional revision alongside the base digest and algorithm version. The two stress cases use a 150 m peak amplitude at 60° strike, with 3.6 km spacing for seed 704 and 5.4 km for seed 9354. Recover spacing and strike from zero crossings of edited minus original ground.
3. Route the edited heights. Sixteen 65×65 pages share a 257×257 domain. The east and south pages own duplicate boundary samples, with the exterior assigned to the last page. A single priority queue orders the flood by spill elevation and domain ID. Each owner resolves its eight neighbours through a one-sample halo. Only the domain perimeter can drain out. Check both ends of every cross-page link carrying contributing area, including diagonal links. A one-cell halo alone cannot resolve a catchment.
4. Compare all owner heights, receivers, spill heights and upstream areas with a single raster solve, in both request orders. Recompute mouths, channels, fan weights and outlet protection with the lab's [whole-domain drainage and fan pass](scripts/diffusion/drainage.js). Apply one shelf contribution to edited height h, using a fixed sea datum for this test, `h + 0.2 W × 30 tanh((0 − h) / 30)`. A provider with a broad reference profile should supply that profile in place of zero. Finalize wet sign, shoreline contact and grade from the result. Compare all fields to the **edited** reference. Changing the coast or redirecting a river is allowed.

The test recomputes the entire bounded region. Its grid uses nominal 90 m spacing and square-cell catchment areas even on the rotated face. It tests ownership and consistency. Production still needs a policy for drainage crossing the outer region, physical cell areas, provider dependencies and invalidation.

## Local relief

Evaluate the [fine residual](scripts/terrain-detail.js) beside `Landforms::fine` on finalized fields. The scalar function accepts a protection flag for quiet deposits, channels and wet/contact sites. The fixture conservatively protects a sample when a supporting vertex touches a stream, shore, flat or protected fan. It tests an explicit quiet-deposit flag separately. The raw charts have no authored quiet-deposit layer.

Keep h ≤ 2 m, grade ≤ 0.005, W ≥ 0.5 and footprints ≥ 90 m unchanged. Elsewhere two bounded waves use body coordinates in metres. Four adjacent pages at 11.25 m pitch exercise 11.25, 45 and 90 m footprints. Require identical wet masks before and after local detail, exact shared heights and equal centred slope estimates using halo samples. Clear the in-memory cache, request pages in reverse, corrupt a cached height and verify exact regeneration. Keys include the regional revision, local algorithm version, seed, footprint and page address. No inference path exists in the fixture.

## Local measurements

Node.js 26.14.0, one run. Each row compares 66,049 regional vertices. Transfers count cross-page receiver links with positive contributing area. The dry wash used two cached charts and the sterile coast used four.

| Site | Spacing | Changed receivers | Transfers | Changed fan weights | Setup ms | Residual p50 / p95 ms | With inputs p50 / p95 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Dry wash | 3.6 km | 48,439 | 1,485 | 0 | 44.1 | 0.109 / 0.118 | 0.633 / 0.886 |
| Dry wash | 5.4 km | 46,917 | 1,476 | 0 | 30.9 | 0.110 / 0.114 | 0.630 / 0.797 |
| Sterile coast | 3.6 km | 48,537 | 1,467 | 15,950 | 48.9 | 0.097 / 0.111 | 0.638 / 0.802 |
| Sterile coast | 5.4 km | 46,089 | 1,473 | 15,678 | 33.9 | 0.108 / 0.110 | 0.629 / 0.668 |

All eight runs including the portable cases matched the single-domain reference exactly. The rotated cases carried 159 and 166 links across the centre seam. Measured spacing was within 0.1 m and strike within 0.001°. Local wet-mask differences and shared slope differences were zero. The dry wash contained no wet samples in the fine pages. Both coast cases exercised wet and dry samples.

Setup measures one uncached regional assembly, revision and single-domain solve with raw arrays resident. It excludes file reads, verification and model loading. Warm timings cover a 65×65 page plus its halo. The residual loop uses 200 measured calls after 40 warmups. The inclusive measurement prepares coordinates, interpolation and masks as well, with 100 calls after 20 warmups. Both exclude cache checks and engine work.

Regional typed arrays occupy 2,774,058 bytes plus 4,194,304 bytes per source chart. Each fine page needs 166,093 bytes of prepared inputs and 17,956 bytes of output. The residual loop allocates no additional scratch arrays. These counts exclude JavaScript objects, temporary routing and verification buffers, and cache copies. Timing and memory estimates apply only to this CPU prototype.
