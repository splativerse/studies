# Seamless materials

Open [Plantae](https://splativerse.github.io/studies/plantae/dist/plantae.html#textures), [Lithos](https://splativerse.github.io/studies/lithos/dist/lithos.html#textures) or [Botanist](https://splativerse.github.io/studies/botanist/dist/botanist.html#textures). Choose a material, click **2×2** to inspect the repeats and drag on the large tile to move the light. Select any thumbnail to inspect its raw channel. **Relight** returns to the shaded preview.

- **Plantae** samples the selected specimen’s foliage and stem colors. Blade width chooses branching or parallel veins. Rigidity, water storage and age influence the choice of bark, fibres or ribbed skin. Litter uses the potential foliage and substrate, so a dormant plant can still supply a leaf texture.
- **Lithos** derives a surface and a loose grain bed from the parent material. Fabric, bedding, joints, pore space, abrasion and surface deposits influence the maps. Try **Fresh break** in a sample and compare the tile after weathering.
- **Botanist** samples litter across the whole vegetated distribution, weighting forms by their share. Moisture, age and bare area govern the amount. The collection adds the mean substrate and stem and foliage maps for the three most probable forms. At an ice margin, litter uses soil from a vegetated site. The EF climate can support rock lichens on exposed granite. With rock cover at zero, a pure EF survey offers ice alone.

These tiles are reusable surface studies. The GLB exports retain their vertex colors and geometry. Apply the maps separately using repeat sampling and the same UV transform for each channel. Pigments, roughness and depth are illustrative. Relight and 3D sample share one Three.js material, five textures, color spaces and lighting model. Relight moves the key light over a flat tile. The 3D view adds shadows and displacement at the available ground resolution. Without WebGL 2, raw map inspection and export remain available. It omits subsurface scattering, transmission and multiple scattering.

## Ground under the sample

Try [river cobbles](https://splativerse.github.io/studies/lithos/dist/lithos.html#cobbles). Close the material dialog to change the deposit. **Ground & PBR preview** reopens it over the new bed. Drag to orbit, scroll to zoom and click **Relight** to return to the flat tile. In Botanist, open **Compose PBR textures** and select **3D sample**. The preview uses shadows and all five maps on a separate plane. It limits displacement on undersampled ground and uses world-space sampling by default. The plane stays out of the GLB.

**Ground mix** starts from the actual study inputs. A slider changes one share and redistributes the remainder proportionally. **Patch frequency** controls the number of broad noise features per tile. A periodic noise field ranked against a sampled histogram assigns the requested area fractions approximately. The two nearest materials blend at each transition. The generator adjusts their height ranges before calculating normals and occlusion.

- Lithos uses the displayed clast materials and weights them by the square of the long axis. Local sediment uses a tile width of four reference stones up to 1.25 m. Plated fields can span 4.8 m per tile, with more independent stacks and finer grains. Volcanic fields have independent substrate sizes. Sorting and fill change the gravel fraction.
- Plantae uses the selected members, their crown footprints and the ratio of surface stock to turnover. Lichen gets a separate host and thallus mix. The plant survey floor defaults to one metre.
- Botanist uses the substrate frequencies of all 512 samples. Grass and leafy vegetation contribute thatch and humus. Lichen and leafless forms supply no blade litter. The preview samples up to nine vegetated plots or 25 for grassland. Prairie plots repeat local grass clumps across the sampled ground at the chosen density. Planting positions use the dominant world-space material at the root.

**3 matching ground tiles** writes three five-map folders plus one recipe. Keep orientation and UV scale consistent. The first seed supplies a shared strip on all four sides. After deformation, the other two fields blend toward that strip before normal and occlusion calculation. The shared strip can still make patterns visible over large areas.

To combine studies, extract `recipe.json` from a ground ZIP and choose **Mix in ground** on another ground tile. The first ground mix in the file contributes half the initial area. The active seed and wavelet controls regenerate the mixture. The smaller tile repeats an integer number of times across the larger one, so physical scale is approximate. The import supports up to 16 repeats per axis, 20 components and 100 litter types. **Reset** restores the starting mix. Export a new ZIP to keep edits. A study's specimen or survey JSON preserves the original study settings.

## Surface patterns

The **Litter** menu offers loose scatter, clustered fall, windrows, deep litter and woody debris. **Litter groups** controls the number of deposits. A single group can be a leaf, a bundle of needles, a forked stick or a whole fern spray. Deep litter adds successive falls, with more passes for small leaves. Each layer covers the pigment and roughness below it and compresses the available relief. The distribution represents the stand or biome mixture. It does not trace individual leaves back to tree coordinates.

The **Rock** menu appears for compatible mineral components. Broad ledges follow a shared direction, thin flakes overlap in smaller stacks and broken slabs have more independent headings. The original surface exposes the substrate. Rock and plant patterns can coexist on a mixed floor. The baker applies the stone field first, then adds litter on eligible ground. Ice and designated outcrops exclude litter.

## Octaves

**Octaves** selects one to seven noise bands. **Persistence** sets the fraction of amplitude passed to each finer band. **Lacunarity** multiplies its frequency by 1.5 to 3. **Variation strength** controls the combined amplitude. Start at four bands, 55% persistence and 2× lacunarity. Raise persistence for finer mottling. Lower it to emphasize broad changes in tone.

The tile starts at two cycles. Each finer band rounds to a whole cycle count to close the edges. The baker stops at the smaller of 256 cycles and half the pixel width. One seeded field varies pigment, roughness and height together. Normals and occlusion follow the resulting relief. World blend applies a second field across tile boundaries at a coarser scale and fades unresolved detail. The ZIP stores these controls with the recipe.

## Wavelet controls

Try bark at **Broad warp** 35 and **Wavelet drift** 45. Reduce **Fine detail** to smooth out the fibres while retaining the furrows. Keep the seed fixed to compare the same surface.

The [transform](wavelet.js) adapts the [undecimated à trous algorithm](https://www.astro-wise.org/Presentations/LC2008_i-Science/StarckLeiden08.pdf#page=25). A separable cubic B-spline filter with weights [1, 4, 6, 4, 1] / 16 smooths the field with successively doubled spacing. Subtracting each smooth result from its input yields an aligned detail band. With neutral settings the sum of these bands and the residual reconstructs the source.

**Broad warp** bends all bands with a shared periodic displacement. **Wavelet drift** varies the displacement by scale, leaving the coarsest residual on the broad flow. **Fine detail** adjusts bands with filter spacing up to 1/128 of the tile. **Mid detail** adjusts the rest, through 1/32. At 100% a band retains its original amplitude. **Relief** scales the height-to-width ratio used for normals, occlusion and displacement metadata.

[Procedural features](surface.js), bilinear sampling, filtering and finite differences all wrap in both directions. Leaves and twigs crossing an edge continue on the opposite side. RGB, roughness and height share one deformation. Normals and occlusion are computed after reconstruction. The 512 px preview runs in a worker. The export resamples at the chosen resolution, so fine details can differ.

## Files and replay

Select one PNG, a five-map ZIP or the complete collection. Each ZIP contains `recipe.json`. The collection uses one subfolder per material. Tile seeds default to the study seed or the featured specimen’s seed. Seed changes stay with the individual tile while the dialog is open. Wavelet controls apply across the collection. **Reset** restores the current tile’s seed and neutral controls.

| Map | Interpretation |
| --- | --- |
| `albedo.png` | sRGB surface color with no preview light or occlusion |
| `normal.png` | Linear tangent-space RGB, +Y up. Invert green for a −Y renderer. |
| `roughness.png` | Linear grayscale, white is rough |
| `height.png` | Linear relative relief, white is high. Multiply by `displacementPerTile` and tile width for optional displacement. |
| `ao.png` | Linear ambient occlusion, white is open. This approximates local cavities from multiscale height differences. |

The PNGs store 8 bits per channel. Color conventions follow the [Khronos glTF material reference](https://www.khronos.org/files/gltf20-reference-guide.pdf#page=4). The grayscale maps are separate. The rock recipe includes a scalar metalness where applicable.

Pass the parsed JSON to this function to reproduce the RGBA bytes of any tile. Preserve the size, seed, recipe, controls and generator revision.

```js
import { bake } from './materials/bake.js'

function replay(manifest, index = 0) {
  const { recipe, seed } = manifest.tiles[index]
  return bake(recipe, seed, manifest.size, manifest.controls)
}
```

From the repository root, install dependencies in Plantae, Botanist and Lithos. Run `node --test materials/materials.test.js`. After changing the shared generator, rebuild all three studies. The standalone pages include their own worker and the [fflate](https://github.com/101arrowz/fflate) ZIP writer supplied with Three.js.

## Sampling over long distances

Select **World blend** in a 3D sample to compare it with **Tile grid**. The switch changes the surface preview while the camera and specimen positions stay fixed. The raw maps and 2×2 view remain periodic. The left images below use a regular grid and the right images use world blending.

![Identical palm and basalt compositions with grid and world sampling](world-comparison.webp)

The [sampler](tiling.js) takes X and Z in metres, the tile width and an unsigned seed. Adjacent terrain patches must use the same world origin and seed. Following [Heitz and Neyret](https://eheitzresearch.wordpress.com/722-2/) and [Mikkelsen](https://raw.githubusercontent.com/mmikk/mmikk.github.io/master/papers3d/mm_hex_compressed.pdf), each triangle of a warped world-space lattice selects three translated and rotated regions of the same source tile. Fourth-power weights concentrate transitions near patch boundaries. All maps share offsets and weights. The shader rotates each sampled tangent normal back into the shared frame before blending. The orientation of directional features can vary across patches. Explicit gradients keep mip selection independent of the offsets. A second, slower world-space field varies the albedo.

This implementation uses three lookups per channel. It omits histogram matching. Sharp features may blend at patch edges. Large worlds should preserve integer lattice coordinates across origin rebasing and evaluate local fractions near the camera to avoid float precision loss. Renderers using only the exported PNGs will still see repeats. The ZIP identifies the world sampling convention and includes the seed and tile width. Use the companion function `patchSamples` to recover UVs and weights with a top-left image origin.

Run `node --test materials/tiling.test.js` to check continuity and the correlation at one tile of displacement. Over a 1,024 m synthetic sinusoidal test signal, normalized similarity falls from 1.000 for regular repetition to −0.006 for this seed. This measures the sampling pattern on a synthetic signal. Distinctive shapes can still recur.
