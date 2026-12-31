#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

case "$*" in
    --release|--check) profile=--release ;;
    "") profile=--dev; export CARGO_PROFILE_DEV_DEBUG=0 ;;
    *) echo "Usage: $0 [--release|--check]" >&2; exit 1 ;;
esac

out=packages/ns-language-classifier/dist
if [ "${1:-}" = --check ]; then
    # Compare in memory before any build can overwrite stale checked-in weights.
    cargo test --locked -p ns_language_classifier_ngram_train --test weights committed_weights_match_the_training_data
    pnpm --filter ns-language-classifier-weights build
else
    pnpm build:weights
fi

# Keep WASM and weights separate so the browser can cache each asset.
wasm-pack build apps/ns_language_classifier --target web --out-name classifier \
    --out-dir "../../$out" --no-pack --no-opt "$profile" --locked
pnpm --filter ns-language-classifier build
