# Working in Studies

Studies maintains the JavaScript experiments and the Vulkan sources derived from them. Splativerse consumes these sources. Read [the development workflow](README.md#develop-shaders-for-splativerse) and the relevant study's README and field notes before changing a model.

## Where to work

- Edit the study in this checkout. Start with `git status -sb` and preserve unrelated work. Keep local handoff notes, generated cases and machine-specific paths out of commits.
- Prototype in JavaScript. Keep the seed, physical units, model assumptions and controls reproducible. Save an example that demonstrates the feature. Check another seed and scale.
- When a model change affects the shader, follow it through the adapter, GLSL and comparison. If the GPU implements only part of the model, describe that boundary and any remaining difference.
- Studies owns the source and verification case. The Splativerse provider owns stable identities and placement. Ray owns material mapping, lighting, visibility, level selection and transitions. Coordinate changes to shared inputs with the consumer.

## Check the affected paths

Run commands from the repository root. Each study has its own npm package. For example, use `npm ci --prefix hydros` if dependencies are missing, then `npm test --prefix hydros` and `npm run build --prefix hydros`. Open the resulting standalone page and check a seeded example. The [CLI](cli/README.md) reads the built HTML.

- Include rebuilt `dist/<study>.html` with browser source changes. Rebuild affected consumers of shared code. Botanist uses Plantae and Lithos. Planet Lab uses Atmos, Orbis, Hydros and the shared atlas textures. The four space studies share `atlas/`. Sonus and Animalia share `acoustics/`. Changes to the embedded navigation or theme affect all studies.
- For CLI changes run `npm test --prefix cli`. For materials run `node --test materials/*.test.js`. Shader-only changes use the local [Vulkan checks](vulkan/README.md).
- Run `git diff --check` and review the changed paths. Report what was checked locally and which checks still require the engine.
