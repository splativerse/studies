"""Use only the small coarse model on six overlapping tangent charts."""

import json
import sys
import time
from pathlib import Path

import numpy as np
import torch
from generate import MundusPipeline
from terrain_diffusion.models.edm_unet import EDMUnet2D


@torch.no_grad()
def main(model, path, output):
    guide = json.loads(Path(path).read_text())
    maps = np.asarray(guide["values"], np.float32).reshape(6, 160, 160)
    torch.set_num_threads(2)
    start = time.perf_counter()
    coarse = EDMUnet2D.from_pretrained(model, subfolder="coarse_model").eval()
    settings = MundusPipeline.load_config(model)
    if settings["native_resolution"] != 90:
        raise ValueError("Use the 90 m checkpoint")
    results = []
    for face, height in enumerate(maps):
        world = MundusPipeline(**settings, seed=guide["seed"] + face, caching_strategy="direct")
        world.coarse_model = coarse
        world.set_cond_snr([0.04, 0.4, 1.0, 0.4, 1.0])
        fields = [height, 12 - 0.006 * np.maximum(0, height), 500, 1100, 40]
        for channel, plane in enumerate(fields):
            world.set_custom_conditioning_import(
                channel, np.broadcast_to(plane, height.shape), 0, 0, rebuild=False
            )
        with world.bind():
            # Keep eight cells beyond each face for cross-fading. The last
            # plane accumulates the weights of overlapping inference windows.
            grid = world.coarse[:, 16:144, 16:144]
            heights = grid[:2] / grid[-1:]
            metres = torch.sign(heights) * heights.square()
            results.append(metres.numpy())
            print("Face", face, "elapsed seconds", time.perf_counter() - start, flush=True)
    result = np.stack(results)
    if result.shape != (6, 2, 128, 128) or not np.isfinite(result).all():
        raise ValueError("Invalid coarse field")
    result.astype("<f4").tofile(output)


if __name__ == "__main__":
    main(*sys.argv[1:])
