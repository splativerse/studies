# Plantae growth and geometry

Read the [source map and known approximations](README.md) and [native mesh contract](../../vulkan/ENGINE.md#plantae). Run commands from the repo root.

- Start with the matching JavaScript recipe and growth model. Check a solo plant and, when placement or competition changes, a stand. Keep the seed and camera fixed for silhouette comparisons.
- Keep `study.mjs`, `layout.h` and the assertions in `growth.hpp` aligned. Keep shared geometry evaluation in `geometry.glsl` so the preview and compute expansion use the same formulas. Test all six primitive types after changing shared logic.
- Preserve the distinction between founder geometry and repeated poses. Check which coordinates are already placed before applying transforms. GPU append order can vary. Keep stable identifiers upstream.
- Run `make -C plantae/vulkan test` and `make -C vulkan engine-test`. The native check samples one primitive per populated bin. For expansion or placement changes, inspect a [full mesh export](../../vulkan/ENGINE.md#plantae) too.
- Use the [shared prairie fixture](README.md#shared-ray-compatibility-check) for Rust compatibility. Report blade counts, pose counts and seed heads separately. Measure GPU time independently of storage savings.
