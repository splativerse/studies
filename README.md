# Splativerse planetary studies

**[Open the interactive studies](https://splativerse.github.io/studies/)**

Explore how plants grow, rocks weather, clouds form and waves travel on different worlds. Pick a study and change one condition at a time. Keep the seed fixed to compare how the same starting point responds.

| Run in your browser | Try this | Documentation |
| --- | --- | --- |
| [Plantae](https://splativerse.github.io/studies/plantae/dist/plantae.html) | Change the axial tilt and follow a tree through its seasons. | [Guide](plantae/) · [Field notes](plantae/STUDY.md) |
| [Lithos](https://splativerse.github.io/studies/lithos/dist/lithos.html) | Compare fresh fractures and weathered surfaces on Earth, Titan and Pluto. | [Guide](lithos/) · [Field notes](lithos/STUDY.md) |
| [Atmos](https://splativerse.github.io/studies/atmos/dist/atmos.html) | Build a cloud system or compare [water rain](https://splativerse.github.io/studies/atmos/dist/atmos.html#rain) with [methane rain](https://splativerse.github.io/studies/atmos/dist/atmos.html#methaneRain). | [Guide](atmos/) · [Field notes](atmos/STUDY.md) |
| [Hydros](https://splativerse.github.io/studies/hydros/dist/hydros.html) | Watch a wave cross a shelf or freeze the surface of a [methane lake](https://splativerse.github.io/studies/hydros/dist/hydros.html#ice). | [Guide](hydros/) · [Field notes](hydros/TRANSFER.md) |

The studies run locally in your browser. Plantae, Lithos and Hydros use WebGL 2. The field notes explain the models, assumptions and limits of each experiment.

## Appearance

Use the top row to switch studies or select **Studies** to return to the launcher. The monitor button follows your system theme. Choose the sun for light mode or the moon for dark mode. The website remembers the setting across all four studies when browser storage is available.

## Run offline

[Download the repository](https://github.com/splativerse/studies/archive/refs/heads/main.zip), extract it and open the top-level `index.html`. Each study also works on its own as a single HTML file in its `dist/` directory. No server or installation is needed.

## Develop a study

Each folder has its own source, dependencies, examples and tests. Keep the repository layout intact when building. Each build embeds the shared theme and navigation in its standalone HTML. With Node.js and npm installed (tested with Node.js 26), run these commands inside the study you want to change.

```sh
cd hydros
npm ci
npm test
npm run build
```

Open `dist/hydros.html` to check the result. Substitute the corresponding folder and filename for another study. GitHub Pages serves the root of `main`, so commit the rebuilt HTML alongside source changes.

## Add a study

Add one entry to [studies.js](studies.js) and a matching `previews/<id>.png`. The launcher and navigation use the same list. Follow an existing study’s layout, set `data-current` on the navigation to its ID, and build `<id>/dist/<id>.html` with [embedShell](embed.mjs). Rebuild every study after changing the shared files so the offline pages include the new links.
