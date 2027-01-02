"""Local inference with the Splativerse fork of the 90 m WorldPipeline."""

import json
import sys
import time
from pathlib import Path

import numpy as np
import torch

fork = Path(__file__).resolve().parents[3] / "out/diffusion/terrain-diffusion"
if not (fork / "terrain_diffusion/inference/world_pipeline.py").is_file():
    raise RuntimeError("Missing Splativerse fork. Run planet/scripts/diffusion/setup.sh")
sys.path.insert(0, str(fork))
from terrain_diffusion.inference.world_pipeline import WorldPipeline
from weights import load_weights


class PlanetPipeline(WorldPipeline):
    def _init_conditioning(self):
        # Skip the synthetic Earth maps. All five channels come from our grid.
        if len(self.custom_conditioning_imports) != 5:
            raise ValueError("Expected five input fields")

    def _sample_raw_conditioning(self, ci0, ci1, cj0, cj1):
        # Upstream merges each finite import into this buffer. Reject queries
        # outside the supplied context rather than filling in missing cells.
        i, j = self.custom_conditioning_import_origins[0]
        h, w = self.custom_conditioning_imports[0].shape
        if ci0 < i or cj0 < j or ci1 > i + h or cj1 > j + w:
            raise ValueError("Insufficient Planet Lab context")
        return np.zeros((5, ci1 - ci0, cj1 - cj0), dtype=np.float32)


@torch.no_grad()
def guides(world, x, y, output):
    # Same normalization as the pinned WorldPipeline. Heights are encoded
    # as signed square roots. Treat the last plane as overlap weights.
    for stage, grid, scale, n in [
        ("coarse", world.coarse, 256, 16),
        ("regional", world.latents, 8, 128),
    ]:
        start = time.perf_counter()
        i, j = (y + 512) // scale - n // 2, (x + 512) // scale - n // 2
        data = grid[:, i:i + n, j:j + n]
        channels = data[:-1] / data[-1:]
        h = channels[0] if stage == "coarse" else channels[4] * 38.6 - 31.4
        z = (torch.sign(h) * h.square()).cpu().numpy()
        if not np.isfinite(z).all():
            raise ValueError("Invalid guide")
        z.astype("<f4").tofile(output + "." + stage)
        print(stage, "seconds", time.perf_counter() - start, z.min(), z.max(), flush=True)


def main(model, path, output, mode="full", device="cpu"):
    if mode not in ("full", "guides"):
        raise ValueError("Choose full or guides")
    config = json.loads(Path(path).read_text())
    h = np.array(config["values"], np.float32).reshape(192, 192)
    torch.set_num_threads(8)
    torch.manual_seed(config["seed"])
    start = time.perf_counter()
    settings, models = load_weights(model, PlanetPipeline)
    world = PlanetPipeline(
        **settings,
        seed=config["seed"],
        latents_batch_size=1,
        torch_compile=False,
        caching_strategy="direct",
        cache_limit=512 * 1024**2,
    )
    for stage, network in models.items():
        setattr(world, stage, network)
    world.to(device)
    if world.native_resolution != 90:
        raise ValueError("Expected the 90 m model")
    world.set_cond_snr([0.04, 0.4, 1.0, 0.4, 1.0])
    # Fixed climate controls for the terrain test. Temperature in C, standard
    # deviation in hundredths of C, precipitation in mm/yr and CV in percent.
    inputs = [h, 12 - 0.006 * np.maximum(0, h), 500, 1100, 40]
    for k, value in enumerate(inputs):
        world.set_custom_conditioning_import(
            k, np.broadcast_to(value, h.shape), config["i"], config["j"], rebuild=False
        )
    with world.bind():
        x, y = config["x"], config["y"]
        print("Ready in seconds", time.perf_counter() - start, flush=True)
        if mode == "guides":
            return guides(world, x, y, output)
        begin = time.perf_counter()
        z = world.get(y, x, y + 1024, x + 1024, with_climate=False)["elev"].cpu().numpy()
        print("Inference seconds", time.perf_counter() - begin, flush=True)
        if z.shape != (1024, 1024) or not np.isfinite(z).all():
            raise ValueError("Invalid output")
        z.astype("<f4").tofile(output)
        check = world.get(y + 128, x + 256, y + 640, x + 768, with_climate=False)
        error = np.abs(check["elev"].cpu().numpy() - z[128:640, 256:768])
        print("Max overlap difference (m)", error.max())


if __name__ == "__main__":
    main(*sys.argv[1:])
