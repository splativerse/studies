# Shared Vulkan stages

Use [README.md](README.md) for the visual or audio comparison and [ENGINE.md](ENGINE.md) for native dispatch. Run commands from the repo root. Plantae's growth and expansion sources live in [plantae/vulkan](../plantae/vulkan/AGENTS.md).

- Freeze a JavaScript target with `--js-only` before tuning GLSL. Replay with `--target` into a separate directory. Inspect the feature under study and the raw channel errors. Recreate targets after changing their layout.
- Compare the original model to the fitted representation first, then compare JavaScript and Vulkan using identical inputs. See [the splat guide](../SPLATS.md) for surface, volume and lighting checks.
- Keep reusable compute outputs independent of the preview camera. Preserve the meaning and units of each channel. Document changes to the host inputs, descriptors or passes alongside the shader and update the case version for incompatible layouts.
- For a new study, connect its adapter in `compare.mjs`, its native example in `engine.mjs`, and its compute shader in the Makefile. Add a seeded comparison in `check.mjs`. Reuse existing kernels where the representation matches.
- Run `make -C vulkan test` for comparisons and `make -C vulkan engine-test` for native cases. For shared layout or catalogue changes follow with `node vulkan/engine.mjs --all --check`. Keep local cases in ignored build directories.
