# Rendering Bézier Gaussians

Open [Cosmic web](https://splativerse.github.io/studies/cosmos/dist/cosmos.html#web) with seed 1729. Select **Trace** to see a sample of the cubic centerlines in cyan with orange endpoints. Toggle **Ellipsoid** for the original single-kernel approximation at the same parent count. Compare **Void walls** without changing the seed. **Span** sets the reach of each source and **Bend** changes curvature. In the web, bending also moves the shared cell boundaries.

## One source

The renderer can use the same curve as a line of emission or a line of extinction. For a parent of integrated weight W, assign fraction f to the curve and 1 − f to an ordinary Gaussian. The continuous curved contribution at position x is

```text
B(t) = (1−t)³ P₀ + 3(1−t)² t P₁ + 3(1−t) t² P₂ + t³ P₃
w(t) = 6t(1−t) [1 + g(2t−1)]
ρ(x) = W f ∫₀¹ w(t) N₃(x − B(t), σ²I) dt
```

N₃ is a unit-integral Gaussian. The gradient g lies in [−1,1]. Positive values favor P₃. The integral of w is one. The measure is per unit parameter. A slow section of a curve is denser per unit length. For a uniform arc-length sweep another renderer could multiply by the speed and renormalize. That would describe a different field.

Each parent has a single linear RGB response. **Weight gradient** varies the density along the curve. The attachment side is seeded. Positive gradients bias the curve toward the side carrying the knot. Changing the gradient can move the centroid. Integrated weight stays fixed. This model is an experiment in curved volumetric support, distinct from fitting triangular surface patches in [BG-Triangle](https://arxiv.org/abs/2503.13961).

## Reading the field

Choose **Relightable field**. Use the normal field coordinate scale for XYZ and sigma. Each entry of `bezier.curves` is an array in `bezier.schema` order.

```text
row, sigma, P0.xyz, P1.xyz, P2.xyz, P3.xyz, curveFraction, gradient, attachment, knotT
```

Read weight, component and material from `rows[row]`. A missing curve or a zero fraction uses the original ellipsoid. A fraction of one uses only the curve. For intermediate fractions the three coupling experiments are

| Code | Coupling | Treatment of the ordinary component |
| --- | --- | --- |
| 0 | Independent | Use the original row. A deterministic random draw chooses whole sources according to Curve share. |
| 1 | Diffuse sheath | Keep the row center and add 3σ²I to its covariance. |
| 2 | Embedded knots | Place a compact Gaussian at B(knotT) with covariance (0.83σ)²I. |

**By structure** chooses knots for web filaments and bridges, sheaths for sheets, dust and diffuse gas, and independent assignment for many stellar populations. Compact stars can remain ordinary at any share. The current count reports both kinds after coupling. Compare weight per parent across settings, since the primitive count can change. The base rows, stellar subdivision and the offline pyramid keep the original parent moments. A renderer drawing the hybrid must replace the assigned fraction of each parent to avoid double counting.

For the interacting pair, `motion.controls` uses time as the parameter. It moves a parent through a 12 Myr interval. The spatial controls above are world-space positions at the saved instant. Moving all four by the change in parent position approximates transport over a short interval. Regenerate for another epoch to update orientation and stretching.

## Cost and checks

The [shared WebGL implementation](../atlas/sweep-renderer.js) uploads one 27-float instance per curved contribution including its material, signed gradient, four incident fluxes and four optical depths. The control polygon length divided by σ chooses 3, 6 or 12 intervals with breaks at 10 and 26. The reusable [integration rule](../atlas/bezier.js) finds the mean position and linear regression against standardized t within each interval using the base density. It adds the outer product of that slope to σ²I and applies the gradient at the interval mean. Each interval projects as an ordinary elliptical footprint. This approximation preserves integrated weight but loses higher moments within a segment. Check tight bends, grazing views, thin slices and unusually long spans for visible segmentation.

CPU preview and the static PLY exporter use the same rule to expand the spatial curves. PLY loses the curves, ancestry, motion and independent extinction channels. Use the JSON for renderer experiments. Compact uploads save transfer relative to the expansion. The GPU still pays for every projected footprint and its overlapping pixels. **Benchmark** measures the selected view on the current device.

A minimal test uses a single straight segment with evenly spaced controls, zero gradient and f = 1. Its mean is the midpoint and its covariance is σ²I + (P₃−P₀)(P₃−P₀)ᵀ/20. Verify that integration along any view axis preserves weight. Repeat with reversed control order and reversed gradient. The projected result should agree up to rounding.
