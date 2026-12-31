#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

case "$*" in
    --release) profile=--release ;;
    "") profile=--dev; export CARGO_PROFILE_DEV_DEBUG=0 ;;
    *) echo "Usage: $0 [--release]" >&2; exit 1 ;;
esac

out=packages/ns-language-classifier/dist
cargo run --locked -p ns_language_classifier_ngram_train

# Keep code and training data separate so the browser can cache each asset.
wasm-pack build apps/ns_language_classifier --target web --out-name classifier \
    --out-dir "../../$out" --no-pack --no-opt "$profile" --locked
cp crates/ns_language_classifier_n_gram/ngram.bin "$out/"
pnpm --filter ns-language-classifier build
