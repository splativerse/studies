# Why Studies uses splats

Stand next to a tree and you can see light through gaps between leaves. Move back until the tree covers a few pixels. The individual leaves disappear, but the shape of the crown, the light it catches and the shadow it casts still matter. At the horizon the same questions apply to a whole patch of forest.

A **splat** represents a contribution spread over a region. In these studies a Gaussian describes how strongly the region contributes near its centre and how that strength falls off. Its **covariance** describes its size, orientation and shape. A long, narrow Gaussian can follow a filament. A flat one can follow a surface.

The appeal for ray tracing is that the same spatial description can carry several kinds of information about light. A surface sample can tell the renderer how much area faces the sun. A dust sample can describe how much light a ray loses on its way to a star. Keeping those quantities separate lets the renderer change the lighting or viewing direction. The right data depends on what the splat represents.

## Choose a shape

| Form | What it preserves | Where to use it |
| --- | --- | --- |
| Point Gaussian | A centre and an equal spread in every direction. The atlas `point` mode averages the three axis variances, preserving their sum. | Compact sources and a diagnostic for what is lost when orientation disappears. A point still has finite width. |
| Ellipsoidal Gaussian | A centre and full covariance, including tilt and different widths along the principal axes. | Cloud lobes, dust, clusters and elongated knots. The atlas calls this `classic`. |
| Cubic Bézier Gaussian | A Gaussian swept along a curve defined by four control points. The width, integrated weight and density gradient describe the material along it. | Rings, arcs, filaments and curved outflows. The atlas `bezier` mode can mix a curve with an ordinary Gaussian. |
| Piecewise cubic spline | A longer path expressed as connected cubic Bézier spans. Assign each span its share of the total weight and inspect the joins. | Paths with several bends. The atlas accepts individual cubic spans. Rational weights and continuously varying widths need conversion. |
| Tangent patch | A small oriented surface with a Gaussian footprint. | Rock faces in Lithos and water in Hydros. Their overlap and lighting rules differ. |

For a curved source, the [atlas expansion](atlas/bezier.js) uses 3, 6 or 12 ellipsoids per span according to length and width. If a knot keeps 30% of a parent's weight, the curve gets the remaining 70%. Drawing the full parent as well would double count part of the light. See [the curve model](cosmos/BEZIER.md) for the integration rule and the distinction between a path through space and motion through time.

## Decide what the ray should collect

| Representation | Data to keep | How to use it |
| --- | --- | --- |
| [Opaque surface](vulkan/surface.comp) | One-sided area, centre, tangent covariance, facing distribution, shading normal, linear colour and a material association | Resolve the visible layer. Area and orientation determine how much light the surface can intercept. The engine supplies the material mapping. |
| [Water surface](hydros/src/gaussian.js) | Height, slopes, orientation, widths, weight, foam and ice | Blend overlapping tangent estimates with normalized weights to reconstruct one surface. |
| [Cloud volume](atmos/BODIES.md) | Centre, covariance and integrated extinction in m² | Reconstruct extinction in m⁻¹. Integrate along the ray to get optical depth τ. Transmission is exp(−τ). Overlapping media add optical depth before conversion to opacity. |
| [Relightable space field](atlas/README.md#relighting-a-field) | Geometry, weight, intrinsic linear RGB, component, up to four incident fluxes and four optical depths | Keep luminous tracers, embedded sources and absorbing dust distinguishable. The atlas can change illumination and obscuration after generating the field. |

For example, two overlapping cloud layers with optical depth 0.5 each transmit about 37% of the incoming light. Two overlapping estimates of a water surface 2 m high should still give a height of 2 m. Reusing the same accumulation rule for both would give the wrong result.

## From geometry to the horizon

Ray chooses detail according to projected size. The intended progression for vegetation is **triangles → groups of leaves or blades → a crown or plant → a grove → a forest patch**. Each step can use fewer splats. A single splat can eventually stand for many objects if it preserves the properties visible at that scale.

**Avoid assigning one equal-weight Gaussian to every triangle.** Subdividing one side of a leaf would then give that side more influence even though its area stayed the same. Keep a meaningful piece such as a blade together when possible. For an irregular rock, [sample by physical surface area](vulkan/rock.mjs). Preserve geometric orientation separately from shading normals so a smooth highlight cannot tilt the footprint.

When combining compatible samples, preserve both their individual spread and the distances between their centres. Two small clusters far apart need a broad parent along the line joining them. The [Cosmos coarsener](cosmos/src/coarsen.js) does this within each population and retains the child mapping. A forest also needs to account for branches hiding one another. Simply summing tree colours would make the distant forest too bright.

In the [prairie compatibility check](plantae/vulkan/README.md#shared-ray-compatibility-check), 37,120 blade triangles became 1,856 pieces and then 464, 116, 29, 8, 2 and 1 splat. The test preserved 1.66504 m² of one-sided area across levels. It covered one material on the nine founders before placement. It leaves open how the placed stand looks and how to combine different materials at the horizon.

Studies supplies geometry, fields and checks. Ray owns level selection and transitions. The current mesh route supports grouping triangles by material. Direct ingestion of arbitrary curves or precomputed hierarchies and the final mixed-material approximation still need engine work.

## See where the fit fails

### Rock layers

![Four sizes of a layered rock. Each row compares triangles, Vulkan tangent splats and the difference amplified four times.](vulkan/examples/desert-strata.png)

The top row loses the thin ledges along the front. At 21 pixels wide, the outline looks closer, yet the splat image still has about 4.8% more summed display luma. This run holds the 8,192 samples fixed while the projected size changes. It tests the first surface fit. It does not establish a switching distance.

Reproduce it with `node vulkan/lod.mjs` after [local setup](vulkan/README.md#first-comparison). The report in `vulkan/build/lod/report.json` measures lost and excess coverage separately so they cannot cancel.

### Cloud stripes

![Raw cloud extinction on the left, visible horizontal stripes in a partitioned Gaussian fit in the middle, and an overlapping fit on the right.](atmos/examples/humidity-35.jpg)

The middle cloud shows the boundaries of the blocks used to fit it. The right-hand fit lets the Gaussians overlap those boundaries. [The Atmos experiment](atmos/BODIES.md#reproduce-the-horizontal-stripes) also compares both methods at matched counts. Similar average opacity error can hide very different visible defects.

## Check a change

1. Compare the detailed source against its fitted representation. Look at silhouettes, gaps, shadows and transmitted light. For curves, inspect tight bends and joins from several angles.
2. [Compare JavaScript and Vulkan](vulkan/README.md#first-comparison) on the same fitted inputs. A shader can reproduce a poor fit precisely. Check the [native channels](vulkan/ENGINE.md#compute-buffers) before exposure or tone mapping hides differences.
3. In Ray, cross each transition in both directions and change the light direction. Watch for jumps in brightness, coverage, shadow and skyline. Measure rendering time separately from record counts and storage.
