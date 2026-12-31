# Shared space fields

Orbis, Astra, Nebulae and Cosmos share this code. Read the [field schema](README.md#relighting-a-field) and [curve model](../cosmos/BEZIER.md) before changing a representation.

- Preserve the seeded parent field, physical scale, component membership, linear colour, incident flux and optical depth. Verify total integrated weight when splitting a parent between a knot and a curve. Keep spatial controls separate from motion over time.
- Check compact sources, diffuse structures and extinction against a bright background. Compare the same field with `kernel=point`, `kernel=classic` and `kernel=bezier` in the [local comparison](../vulkan/README.md). Inspect tight bends and grazing views for gaps or bright seams.
- For changes to rows or integration, trace the browser, software preview, export and Vulkan paths. Check `vulkan/atlas.mjs`, `vulkan/sweep.glsl`, `vulkan/field.comp` and `vulkan/atlas.comp` from the repo root. The native field check tests light channels that can be invisible in a preview.
- Run the affected studies' tests and rebuild their standalone pages for browser changes. Include all four consumers when shared rendering changes.
