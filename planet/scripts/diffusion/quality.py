"""Compare raw predictions produced from the same guide and fixed footprint."""

import argparse
import json

import numpy as np


def compare(reference, candidate, patch, plot=None):
    shape = (1024, 1024) if patch else (6, 2, 128, 128)

    def load(path):
        z = np.fromfile(path, dtype="<f4").reshape(shape).astype(np.float64)
        if not np.isfinite(z).all():
            raise ValueError(f"Non-finite elevations in {path}")
        # Compare the mean elevation on the interior of each coarse face.
        return z if patch else z[:, 0, 8:-8, 8:-8]

    a, b = load(reference), load(candidate)
    error = np.abs(a - b)
    metrics = {
        "samples": a.size,
        "mean_abs_m": float(error.mean()),
        "p95_abs_m": float(np.percentile(error, 95)),
        "max_abs_m": float(error.max()),
        "waterline_flips": int(((a > 0) != (b > 0)).sum()),
        "reference_wet": int((a <= 0).sum()),
    }
    if patch:
        # Compare the two components of the slope, including changes in direction.
        dy, dx = np.gradient(a - b, 90)
        metrics["mean_gradient_error_m_per_m"] = float(np.hypot(dx, dy).mean())
    else:
        for name, path in [("reference", reference), ("candidate", candidate)]:
            z = np.fromfile(path, dtype="<f4").reshape(shape)
            spread = z[:, 0, 8:-8, 8:-8] - z[:, 1, 8:-8, 8:-8]
            metrics[f"{name}_mean_relief_m"] = float(np.maximum(0, spread).mean())
    if plot:
        plot_patch(a, b, error, plot)
    return metrics


def plot_patch(a, b, error, path):
    from matplotlib.colors import LinearSegmentedColormap
    from matplotlib.figure import Figure

    fig = Figure(figsize=(13, 4.9), facecolor="#0b1721")
    axes = fig.subplots(1, 3)
    fig.subplots_adjust(left=.02, right=.98, top=.89, bottom=.09, wspace=.04)
    land = LinearSegmentedColormap.from_list("land", ["#96af85", "#af987c", "#fcf2dc"])
    sea = LinearSegmentedColormap.from_list("sea", ["#061734", "#146385", "#55b5b7"])
    for ax, z in zip(axes, (a, b)):
        color = np.where((z > 0)[..., None], land(z / max(1, a.max())), sea(1 + z / max(1, -a.min())))
        y, x = np.gradient(z * 3, 90)
        shade = (.70 + .5*x + .5*y) / np.sqrt(1 + x*x + y*y)
        ax.imshow(np.clip(color[..., :3] * (.34 + .78 * shade[..., None]), 0, 1))
    delta = LinearSegmentedColormap.from_list("delta", ["#0b1721", "#895839", "#ffc767"])
    colors = delta(error / 10)
    colors[(a > 0) != (b > 0)] = [0.1, 1, 1, 1]
    axes[2].imshow(colors)
    for ax, title in zip(axes, ("Reference", "Candidate", "Absolute elevation error")):
        ax.set_axis_off()
        ax.set_title(title, color="white", loc="left", pad=10)
    fig.text(.02, .04, "92.16 km across    /    90 m samples    /    Shared elevation colours", color="#a8c6d3")
    fig.text(.67, .04, "Dark 0 m    ·    Gold ≥10 m    ·    Cyan crosses 0 m", color="#a8c6d3")
    fig.savefig(path, dpi=128)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("kind", choices=("cube", "patch"))
    parser.add_argument("reference")
    parser.add_argument("candidate")
    parser.add_argument("--plot", help="Write a side-by-side PNG for a local patch")
    args = parser.parse_args()
    if args.plot and args.kind != "patch":
        parser.error("--plot needs a patch")
    print(json.dumps(compare(args.reference, args.candidate, args.kind == "patch", args.plot), indent=2))
