#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
out=${CARGO_TARGET_DIR:-target}
./scripts/fetch-fasttext.sh
cargo run --locked --release -p ns_language_classifier_linear_train -- --output "$out/linear.bin"
cargo run --locked --release -p ns_language_classifier_eval --features references -- \
    --holdout --linear "$out/linear.bin" --references "$out/lid.176.ftz"
