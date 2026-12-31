#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

case "$*" in
    --release) profile=--release ;;
    "") profile=--dev; export CARGO_PROFILE_DEV_DEBUG=0 ;;
    *) echo "Usage: $0 [--release]" >&2; exit 1 ;;
esac

out=packages/ns-language-classifier/dist
pnpm build:weights

# Keep WASM and weights separate so the browser can cache each asset.
wasm-pack build apps/ns_language_classifier --target web --out-name classifier \
    --out-dir "../../$out" --no-pack --no-opt "$profile" --locked
pnpm --filter ns-language-classifier build
