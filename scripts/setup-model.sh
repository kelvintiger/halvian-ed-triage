#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p .runtime

check_hash() {
  if command -v sha256sum >/dev/null 2>&1; then
    printf '%s  %s\n' "$1" "$2" | sha256sum -c -
  else
    printf '%s  %s\n' "$1" "$2" | shasum -a 256 -c -
  fi
}

model=.runtime/qwen2.5-1.5b-instruct-q4_k_m.gguf
model_sha=6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e
if [[ ! -f "$model" ]]; then
  curl --fail --location --show-error --retry 2 \
    'https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/dd26da4/qwen2.5-1.5b-instruct-q4_k_m.gguf?download=true' \
    --output "$model.part"
  check_hash "$model_sha" "$model.part"
  mv "$model.part" "$model"
else
  check_hash "$model_sha" "$model"
fi

if [[ "$(uname -s)-$(uname -m)" == "Darwin-arm64" ]]; then
  release=b7491
  archive=.runtime/llama-macos-arm64.tar.gz
  if [[ ! -x ".runtime/llama-$release/llama-server" ]]; then
    curl --fail --location --show-error --retry 2 \
      "https://github.com/ggml-org/llama.cpp/releases/download/$release/llama-$release-bin-macos-arm64.tar.gz" \
      --output "$archive"
    check_hash cf3b0dac12f59eea4723cee1a1bb062b7fe9759ca1de50f256bd9576b69b73db "$archive"
    tar -xzf "$archive" -C .runtime
    rm "$archive"
  fi
elif ! command -v llama-server >/dev/null 2>&1; then
  printf '%s\n' 'Install llama-server for your platform from https://github.com/ggml-org/llama.cpp/releases, then run npm start.'
fi
