# Nebulae

[Open the diffuse structure atlas](https://splativerse.github.io/studies/nebulae/dist/nebulae.html). In **Stellar nursery**, isolate a star and move **Obscuration** from zero to five. Change to **Column weight** to recover the same underlying material. Drag to rotate. The wheel zooms and the arrow keys turn the field.

Open the [protoplanetary disk](https://splativerse.github.io/studies/nebulae/dist/nebulae.html#disk) and choose **Trace**. The default 72% curve share leaves 28% of each orbital source in a compact Gaussian on the arc. Move the slider or compare **Ellipsoid** with the same seed. [Bézier and standard Gaussian fields](../atlas/README.md#curves-and-ellipsoids)

Try [zodiacal light](https://splativerse.github.io/studies/nebulae/dist/nebulae.html#zodiacal), move the observer through the field or shuffle the [nursery](https://splativerse.github.io/studies/nebulae/dist/nebulae.html#nursery). [Wavelength experiments](../atlas/README.md#wavelength-experiments)

Compare a [debris belt](https://splativerse.github.io/studies/nebulae/dist/nebulae.html#belt), the [Oort cloud](https://splativerse.github.io/studies/nebulae/dist/nebulae.html#oort) and a [supernova remnant](https://splativerse.github.io/studies/nebulae/dist/nebulae.html#remnant). Each example has its own physical scale. The small reference gallery always uses seed 1729.

**Save study** preserves the settings. **Relightable field** includes every unlit covariance, source and extinction term. **3DGS PLY** bakes direct lighting into color. [Field format and rendering](../atlas/) · [Field notes](STUDY.md)

Open `dist/nebulae.html` offline, or run `npm ci`, `npm test` and `npm run build` here.

In the [dark nebula](https://splativerse.github.io/studies/nebulae/dist/nebulae.html#dark), move **Background emission** toward zero. Compare the illuminated view with **Column weight** to see how a silhouette depends on what shines behind it. **Fine structure** redistributes weight across scales.
