"""Pack and read the Studies Terrain Diffusion GGUF layout."""

import argparse
import json
from pathlib import Path

import numpy as np

ARCH = "studies.terrain.v1"
STAGES = ("coarse_model", "base_model", "decoder_model")


def pack(directory, output, precision):
    from gguf import GGUFWriter, GGMLQuantizationType, quantize
    from safetensors.numpy import load_file

    if output.suffix != ".gguf" or output.exists():
        raise ValueError("Choose a new .gguf file")
    config = (directory / "config.json").read_text()
    if json.loads(config).get("native_resolution") != 90:
        raise ValueError("Expected a 90 m pipeline")
    writer = GGUFWriter(output, ARCH)
    writer.add_string("terrain.config", config)
    writer.add_string("terrain.precision", precision)
    for stage in STAGES:
        folder = directory / stage
        settings = (folder / "config.json").read_text()
        if json.loads(settings).get("_class_name") != "EDMUnet2D":
            raise ValueError(f"Unexpected model in {stage}")
        writer.add_string(f"terrain.{stage}.config", settings)
        tensors = load_file(folder / "diffusion_pytorch_model.safetensors")
        for name, data in tensors.items():
            if data.dtype != np.float32 or data.ndim > 4:
                raise ValueError(f"Expected F32 tensors with at most four dimensions in {stage}")
            # Each output kernel is a row. Keep small gains, frequencies
            # and partial blocks untouched. The network restores tensor rank.
            key = f"{stage}.{name}"
            if precision != "F32" and data.ndim >= 2 and data[0].size % 32 == 0:
                kind = GGMLQuantizationType[precision]
                rows = data.reshape(data.shape[0], -1)
                writer.add_tensor(key, quantize(rows, kind), raw_dtype=kind)
            else:
                writer.add_tensor(key, np.atleast_1d(data))
        print(stage, len(tensors), "tensors")
    try:
        writer.write_header_to_file()
        writer.write_kv_data_to_file()
        writer.write_tensors_to_file()
    finally:
        writer.close()


def load_weights(path, pipeline, coarse_only=False):
    """Return pipeline settings and initialized networks. Keep legacy directories usable."""
    from terrain_diffusion.models.edm_unet import EDMUnet2D

    stages = STAGES[:1] if coarse_only else STAGES
    if Path(path).is_dir():
        return pipeline.load_config(path), {
            stage: EDMUnet2D.from_pretrained(path, subfolder=stage).eval() for stage in stages
        }
    from gguf import GGUFReader, GGMLQuantizationType, dequantize
    import torch

    reader = GGUFReader(path)

    def field(name):
        value = reader.get_field(name)
        if value is None:
            raise ValueError(f"Missing GGUF metadata {name}")
        return value.contents()

    if field("general.architecture") != ARCH:
        raise ValueError(f"Expected a {ARCH} GGUF from weights.py")
    settings = json.loads(field("terrain.config"))
    if settings.get("native_resolution") != 90:
        raise ValueError("Expected a 90 m pipeline")
    networks = {}
    for stage in stages:
        model = EDMUnet2D.from_config(json.loads(field(f"terrain.{stage}.config")))
        expected = model.state_dict()
        state = {}
        for item in reader.tensors:
            prefix, _, key = item.name.partition(".")
            if prefix != stage:
                continue
            if key not in expected or item.tensor_type.name not in ("F32", "Q8_0", "Q4_0"):
                raise ValueError(f"Unexpected tensor or type for {item.name}")
            shape = tuple(expected[key].shape)
            data = dequantize(item.data, item.tensor_type)
            storage = shape or (1,)
            if item.tensor_type != GGMLQuantizationType.F32:
                storage = (shape[0], int(np.prod(shape[1:])))
            if data.shape != storage:
                raise ValueError(f"Unexpected shape for {item.name}")
            state[key] = torch.from_numpy(data.reshape(shape).copy())
        model.load_state_dict(state, strict=True)
        networks[stage] = model.eval()
    return settings, networks


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path, help="Local 90 m checkpoint directory")
    parser.add_argument("output", type=Path, help="New .gguf path")
    parser.add_argument("--precision", choices=("F32", "Q8_0", "Q4_0"), default="F32")
    args = parser.parse_args()
    pack(args.directory, args.output, args.precision)
