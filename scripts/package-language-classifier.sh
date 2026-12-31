#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

case "${1:-}" in
    "") profile=--dev; export CARGO_PROFILE_DEV_DEBUG=0 ;;
    --release) profile=--release ;;
    *) echo "Usage: $0 [--release]" >&2; exit 1 ;;
esac

# The workspace package owns the public API. wasm-pack only generates its
# browser bindings and the binary containing the trained model.
wasm-pack build crates/ns_language_classifier_wasm --target web \
    --out-dir ../../packages/ns-language-classifier-wasm/dist \
    --out-name classifier --no-pack --no-opt "$profile" --locked
