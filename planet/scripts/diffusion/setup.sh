#!/usr/bin/env bash
# Run once from Studies. Never reset a local fork checkout or replace a GGUF.
set -euo pipefail
cd "$(dirname "$0")/../../.."
D=planet/scripts/diffusion
W=out/diffusion
fork=https://github.com/splativerse/terrain-diffusion.git
revision=e8dcb4b1a834ab2f6b1a6f5256ed7c9f2f3e8230
source_dir=$W/terrain-diffusion
mkdir -p "$W"
if [[ ! -e "$source_dir" ]]; then
  git clone "$fork" "$source_dir"
  git -C "$source_dir" checkout --detach "$revision"
fi
if [[ $(git -C "$source_dir" remote get-url origin) != "$fork" ||
      $(git -C "$source_dir" rev-parse HEAD) != "$revision" ]]; then
  echo "Expected $fork at $revision in $source_dir. Existing checkout left alone." >&2
  exit 1
fi
P=$W/venv/bin/python
if [[ ! -x "$P" ]]; then
  uv venv --python 3.12 "$W/venv"
fi
uv pip install --python "$P" --index-url https://download.pytorch.org/whl/cpu torch==2.7.1+cpu torchvision==0.22.1+cpu
uv pip install --python "$P" -r "$D/requirements.txt"
if [[ ! -e "$W/terrain-90m.gguf" ]]; then
  if [[ $# == 0 ]]; then
    "$W/venv/bin/hf" download xandergos/terrain-diffusion-90m \
      --revision 2bb1a93141140040091d44f0770d4ba22c8cf145 --local-dir "$W/model"
  fi
  "$P" "$D/weights.py" "${1:-$W/model}" "$W/terrain-90m.gguf"
fi
