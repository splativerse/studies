"""Verify all F32 parameters against the original 90 m checkpoint."""

import argparse
import json
from pathlib import Path

import torch
from safetensors.torch import load_file

from generate import MundusPipeline
from weights import load_weights


def check(directory, path):
    torch.set_num_threads(2)
    config, networks = load_weights(path, MundusPipeline)
    if config != json.loads((directory / "config.json").read_text()):
        raise ValueError("Pipeline settings differ")
    for name, network in networks.items():
        reference = load_file(directory / name / "diffusion_pytorch_model.safetensors")
        actual = network.state_dict()
        if reference.keys() != actual.keys():
            raise ValueError(f"Unexpected tensor names in {name}")
        for key, value in actual.items():
            if not torch.equal(value, reference[key]):
                raise ValueError(f"Different weights in {name}.{key}")
        print(name, len(actual), "tensors matched")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("gguf", help="F32 GGUF")
    args = parser.parse_args()
    check(args.directory, args.gguf)
