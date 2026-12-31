# Study CLI

[Example renders](#example-renders) · [Prairie in bloom](#prairie-in-bloom) · [Scale guides](#scale-guides) · [Kitty images](#kitty-images) · [JSON round trips](#json-round-trips) · [Controls](#choosing-controls) · [Material options](#material-options)

The [catalogue](../README.md) has 14 entries. Twelve have direct commands, Geologist runs through `./study planet --press detail --view geologist`, and Small Bodies currently has only a measurement script. The CLI opens the local standalone build in headless Chromium. It uses the study's own renderer, file loader and download buttons. Rendering works offline after installation.

## First run

From the repository root, run `./study --help` with Node.js 22 or newer and npm available. The executable Bash launcher also works through a symlink. Without Bash, use `node cli/study.mjs` in place of `./study`.

The CLI lists missing npm packages and asks before installing them in `cli/`. If a command needs a browser, it looks for Chromium or Chrome, then checks the Playwright cache. It offers to download Chromium if needed. Set `STUDY_CHROMIUM` to use a specific executable. The CLI leaves OS packages alone.

Press Enter to decline. Use `--no-install` to skip prompts or `--install-missing` to allow installation unattended. Piped input and JSON read from stdin never trigger a prompt. For manual setup run `npm ci --prefix cli`, then `node cli/node_modules/playwright-core/cli.js install chromium` if you need a browser.

To run `study` from other directories, optionally put a symlink in a directory on your PATH. Input and output files stay relative to the directory you run it from.

```sh
mkdir -p "$HOME/.local/bin"
ln -s "$PWD/study" "$HOME/.local/bin/study"
```

## Quick start

```sh
./study --help
./study lithos --list

./study lithos --preset "Sandstone ledges" --seed 42 \
  --set cleavage=90 --set roundness=8 --texture octaves=6 \
  --texture persistence=65 --texture lacunarity=1.9 \
  --preview out/ledges.png --pbr out/ledges.zip --json out/ledges.json

./study lithos --input out/ledges.json --set small=80 \
  --preview out/debris.png --export glb=out/debris.glb

./study plantae --preset "Open pine" --seed 123 \
  --set age=62 --set mode=Solo --texture litter=mat \
  --texture size=1024 --map albedo=out/needles.png --pbr out/pine.zip

./study botanist --preset Prairie --set "geology=Desert pavement" \
  --texture litter=drift --texture plates=flakes --preview out/prairie.png
```

## Example renders

The CLI produced these PNGs directly. Choose a sample to see it at full size. Each command below works with `--kitty` in place of `--preview FILE`.

| Atmos · Towering cumulus | Cosmos · Four spiral arms |
| --- | --- |
| [![A sunlit cloud with a volume and Gaussian comparison](examples/cloud.png)](examples/cloud.png) | [![A four-armed spiral around a bright galactic core](examples/galaxy.png)](examples/galaxy.png) |
| **Lithos · Sandstone ledges** | **Plantae · Fan palm** |
| [![Layered rock, broken slabs and wedges on sandstone](../lithos/examples/sandstone.png)](../lithos/examples/sandstone.png) | [![A tall fan palm with a skirt of dry fronds](examples/palm.png)](examples/palm.png) |

```sh
./study atmos --config cli/cloud.json --preview out/cloud.png
./study planet --preset "Mixed coast" --seed 1729 --set tick=64 --preview out/planet.png --export field=out/planet.zip
./study cosmos --preset "Spiral galaxy" --seed 65 --set arms=4 --preview out/galaxy.png
./study lithos --config cli/sandstone.json --preview out/sandstone.png
./study plantae --preset "Fan palm" --seed 25486 --preview out/palm.png
```

For [fresh Terrain Diffusion predictions](../planet/scripts/diffusion/README.md#run-locally), save a Geologist view with `./study planet --press detail --view geologist --json out/selected.json`. After the one-time model setup, run `node planet/scripts/diffusion/run.js --input out/selected.json --site saved --out out/selected-90m`. Browser previews alone reuse the bundled example.

## Prairie in bloom

| Plantae · Seed heads | Botanist · Mixed-grass prairie |
| --- | --- |
| [![Golden spikes above a stand of grass blades](examples/seed-heads.png)](examples/seed-heads.png) | [![Flowering herbs growing among four grasses on a shared plot](examples/prairie.png)](examples/prairie.png) |

**Grow one kind of grass.** At the default mature age of 50, the first shoot and a seeded selection of other stems carry tapered clusters of spikelets. The command saves the stand as geometry, an image and a recipe you can open in Plantae.

```sh
./study plantae --preset "Prairie grass" --seed 42 --set mode=Stand \
  --set "reproduction=Seed heads" --set grassDensity=70 \
  --preview out/heads.png --export glb=out/heads.glb --json out/heads.json
```

**Grow a mixed community.** [Open Prairie in bloom](https://splativerse.github.io/studies/botanist/dist/botanist.html#prairie-bloom) or render the same [editable recipe](prairie.json). Seed 414 puts little bluestem, western wheatgrass, blue grama, buffalograss and flowering herbs on a 2.19 m plot. Some grasses carry seed heads while others remain green. The plants share a general grass model, so the spikes are illustrative.

```sh
./study botanist --config cli/prairie.json --preview out/prairie.png --json out/survey.json
./study botanist --config cli/prairie.json --set flowerDensity=0 --kitty
```

The first command is equivalent to selecting `--preset Prairie --seed 414 --set grassDensity=130 --set flowerDensity=140`. Both controls run from 0 to 150. Grasses fill suitable ground first. Flowers spread near established parents where soil, shade and spacing allow. At zero the original plants remain. Changing only `flowerDensity` preserves every grass placement. Open **Space claims** in the browser to see how they share the plot.

## Scale guides

The web studies, PNG previews and Kitty previews use the same scale bar. Click a bar to collapse or restore it. Use `--no-scale` for an unobstructed preview, or save `"scale": false` in a CLI configuration. `--scale` turns it back on.

The bar follows zoom and the projected width. It switches between metric units and uses scientific notation for extreme values. Cloud and water perspectives show the scale at the camera focus. Orbis uses the modeled body radius **R**. Cosmos and Nebulae give light-year equivalents for parsec distances. The cosmic web spans 320 Mpc, about 1.04 billion light-years (Gly).

Only spatial views with a known scale get a bar. Material swatches use the tile width when available. Raw PBR maps, geometry and audio spectrograms stay free of spatial overlays.

## Ground textures

Compare the lobed oak leaves with the fine needles and attached pine sprays. The sandstone normal map shows the steps between overlapping plates.

| Oak · albedo | Pine · albedo | Sandstone · normal |
| --- | --- | --- |
| [![Lobed oak leaves and twigs](examples/oak.png)](examples/oak.png) | [![Fallen pine needles and sprays](examples/needles.png)](examples/needles.png) | [![Tangent normals of stepped sandstone](examples/sandstone-normal.png)](examples/sandstone-normal.png) |

```sh
./study plantae --set foliage=Oak --texture count=245 --texture litter=mat --map albedo=out/oak.png
./study plantae --preset "Open pine" --seed 123 --set age=62 --texture litter=mat --map albedo=out/needles.png
./study lithos --config cli/sandstone.json --texture size=256 --map normal=out/sandstone-normal.png
```

## Kitty images

Add `--kitty` to display the preview in a terminal that supports the [Kitty graphics protocol](https://sw.kovidgoyal.net/kitty/graphics-protocol/). The CLI sends a PNG directly to standard output. You can save the same image with `--preview` in the same invocation. Use `--columns` to override the automatic width.

```sh
./study atmos --config cli/cloud.json --kitty
./study cosmos --preset "Spiral galaxy" --seed 65 --set arms=4 --kitty
./study lithos --config cli/sandstone.json --kitty --columns 60
./study lithos --config cli/sandstone.json --kitty normal --map normal=normal.png
```

For a material study, `--kitty` accepts `albedo`, `normal`, `roughness`, `height` or `ao`. Omit the map name for the 3D scene. Use `--preview` alone on terminals without Kitty graphics. Reserve standard output for one of the image stream, list or JSON. Paths and errors go to standard error.

## JSON round trips

Start with [a cloud](cloud.json) or [a sandstone field](sandstone.json). This configuration selects the same field as the first example.

```json
{
  "module": "lithos",
  "preset": "Sandstone ledges",
  "seed": 42,
  "parameters": { "cleavage": 90, "roundness": 8 },
  "texture": { "octaves": 6, "persistence": 65, "lacunarity": 1.9 }
}
```

```sh
./study lithos --config cli/sandstone.json --set small=80 --save-config out/field.json
./study lithos --input out/field.json --preview out/replay.png --pbr out/replay.zip
./study atmos --config - --set shear=2 --json out/cloud.json < cli/cloud.json
./study atmos --input out/cloud.json --kitty
```

- **CLI settings** use `--config` and `--save-config`. A flat JSON object such as `{"rh":85,"lift":2.5}` also works for study parameters. Command-line settings override file values. A saved configuration records the preset and overrides, including material edits. Ordered button presses and edits are stored as actions. Replaying a shuffle button can generate a new seed. Use explicit seeds for reproducibility.
- **Native files** use `--json` and `--input`. A native file opens in the study's browser UI. `--input` also recognizes CLI settings. When starting from a native file, the CLI embeds its state in the saved configuration. It never takes output paths from a configuration.
- Use `-` as the path for `--input` or `--config` to read standard input, or for `--json` or `--save-config` to write standard output. Keep the study revision fixed when comparing renders.

## Choosing controls

Use `./study --help` for the module index and `./study lithos --help` for module examples. Commander groups the options and suggests corrections for misspelled flags. Colors distinguish headings, controls, values, saved files and errors. Pass `--no-color` or set `NO_COLOR` to turn them off.

`--list` shows a readable table in a terminal and emits JSON when piped. Use `--format text` or `--format json` to choose explicitly. It lists preset names, control keys and button IDs. Add a preset to inspect its options. Each `--set key=value` changes one parameter. Quote names containing spaces. Use `true` and `false` for checkboxes.

Plantae and Lithos support model parameter names and units. Lithos `fields` are also valid preset names. For these two modules, `--input` takes a saved specimen, deposit or field. The other modules use their study JSON and the current browser controls. Select menus accept option values or exact labels. Sliders take their underlying input range, which can be logarithmic or normalized. Use `--press` with a button ID or exact label to switch modes. For example, use `--press groupTab --set medium=saturn --view plan` in Atmos.

| Module | Example preset | Default PNG |
| --- | --- | --- |
| plantae | Open pine | Plant or stand on its ground |
| lithos | Sandstone slabs | Specimen or field on its ground |
| botanist | Prairie | Planted sample |
| atmos | Towering cumulus | Cloud inspector |
| planet | Mixed coast | Two planets and the selected parcel |
| hydros | Titan freeze | Liquid surface |
| sonus | Titan rain | Listener spectrogram |
| animalia | Raven echo | Listener spectrogram |
| orbis | Growth paths | Selected world |
| astra | Red supergiant | Stellar disc |
| nebulae | Stellar nursery | Splat field |
| cosmos | Cosmic web | Splat field |

```sh
./study cosmos --preset "Cosmic web" --seed 65 --preview out/web.png
./study sonus --preset "Titan rain" --seed 76 --export audio=out/titan.wav
./study atmos --press groupTab --set medium=saturn --view plan --preview out/plan.png
```

## Outputs

- `--preview FILE` captures a PNG of the rendered panel. `--view ID` selects a different panel. The frame of a running animation and pixels rendered on different GPUs can vary.
- `--json FILE` saves the native sample or study. `--export BUTTON=FILE` triggers a download such as `glb`, `ply` or `audio` where that button exists. Choose a download button available in the selected mode.
- `--pbr FILE.zip` exports all five [material maps](../materials/README.md) and the adjusted recipe. `--map NAME=FILE.png` exports one of `albedo`, `normal`, `roughness`, `height` or `ao`. Repeat the option for more files. Use `--export p-set=tiles.zip` for three matching tiles and `--export p-all=collection.zip` for the collection.
- Study JSON records the scene settings. Independent material edits live in the ZIP's `recipe.json`. The GLB export contains the study geometry and vertex colors. Apply the exported ground separately.

### Material options

Use `--texture key=value` for Plantae, Lithos and Botanist. Choose `material` first by zero-based index or exact label. Use `--texture material=0 --list` to inspect the active material. Additional controls depend on its contents.

| Key | Values |
| --- | --- |
| seed, size | Unsigned 32-bit tile seed and 256, 512 or 1024 pixels |
| octaves, persistence, lacunarity, strength | 1–7, 0–100, 1.5–3 in tenths, 0–100 |
| plates | none, ledges, flakes, slabs |
| litter | scatter, pockets, drift, mat, brush |
| count, patches, weight-1, weight-2, … | 0–600 litter groups, 1–16 patches and percentages in component order |
| warp, drift | 0–100 |
| medium, fine, relief | 0–200 |
| world | true for world blending or false for a regular grid |

The executable reads the checked-in HTML builds. Rebuild the relevant study after editing its source. Run `npm test --prefix cli` for preset and parameter validation.
