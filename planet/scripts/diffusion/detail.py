"""Compare terrain texture without matching individual ridges between predictions."""

import argparse
import json

import numpy as np
from scipy.ndimage import gaussian_filter


def metrics(z):
    # Report each surface independently. Separate the finest roughness
    # from organized relief so extra high-frequency noise isn't a win.
    fine = gaussian_filter(z, 1)
    medium = gaussian_filter(z, 4)
    dy, dx = np.gradient(z, 90)
    band = fine - medium
    y, x = np.gradient(band)
    xx = gaussian_filter(x*x, 4)
    yy = gaussian_filter(y*y, 4)
    xy = gaussian_filter(x*y, 4)
    coherence = np.hypot(xx - yy, 2*xy) / (xx + yy + 1e-12)
    return {
        "slope_p90_deg": float(np.degrees(np.arctan(np.percentile(np.hypot(dx, dy), 90)))),
        "fine_rms_m": float(np.sqrt(np.mean((z - fine)**2))),
        "band_rms_m": float(np.sqrt(np.mean(band**2))),
        "mean_coherence": float(coherence.mean()),
    }


def shade(z, gain):
    # Fixed north-west lighting. Never stretch contrast per prediction.
    y, x = np.gradient(z * gain, 90)
    light = (.70 + .5*x + .5*y) / np.sqrt(1 + x*x + y*y)
    color = np.where((z > 0)[..., None], [.88, .83, .71], [.23, .52, .62])
    return np.clip(color * (.34 + .78 * light[..., None]), 0, 1)


def main(paths, plot):
    from matplotlib.figure import Figure

    fig = Figure(figsize=(12, 12.7), facecolor="#0c1821")
    axes = fig.subplots(3, 3)
    fig.subplots_adjust(left=.058, right=.985, top=.94, bottom=.055, wspace=.03, hspace=.04)
    for col, (label, pair) in enumerate(zip(("F32", "Q8_0", "Q4_0"), paths)):
        coast, plain = [np.fromfile(p, "<f4").reshape(1024, 1024).astype(float) for p in pair]
        if not np.isfinite(coast).all() or not np.isfinite(plain).all():
            raise ValueError("Invalid raster")
        axes[0, col].set_title(label, color="white", pad=12, fontsize=15)
        for row, (name, raster, x, y, gain) in enumerate([
            ("Highlands", coast, 500, 16, 2),
            ("Inlets", coast, 744, 388, 3),
            ("Low relief", plain, 300, 300, 60),
        ]):
            crop = raster[y:y+256, x:x+256]
            ax = axes[row, col]
            ax.imshow(shade(crop, gain), interpolation="nearest")
            ax.set_xticks([])
            ax.set_yticks([])
            for edge in ax.spines.values():
                edge.set_visible(False)
            if col == 0:
                ax.set_ylabel(f"{name}   /   {gain}×", color="white", labelpad=12, fontsize=13)
            if row != 1:
                print(name, label, json.dumps(metrics(crop)))
    fig.text(.06, .022, "23.04 km across each window     /     90 m samples     /     Vertical exaggeration held fixed across each row",
             color="#adcad8", fontsize=11)
    fig.savefig(plot, dpi=110)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--coast", nargs=3, required=True, metavar=("F32", "Q8", "Q4"), help="Seed 27 rasters")
    parser.add_argument("--plain", nargs=3, required=True, metavar=("F32", "Q8", "Q4"), help="Seed 73 rasters")
    parser.add_argument("--plot", required=True)
    args = parser.parse_args()
    main(zip(args.coast, args.plain), args.plot)
