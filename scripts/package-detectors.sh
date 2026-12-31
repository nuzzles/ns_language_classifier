#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
out=${CARGO_TARGET_DIR:-target}

# Only the native trainer needs Burn. The browser sums pre-trained rows.
./scripts/fetch-fasttext.sh
cargo run --locked -p ns_language_classifier_linear_train -- --output "$out/linear.bin"
linear=packages/ns-language-classifier-linear-weights/dist
fasttext=packages/ns-language-classifier-fasttext-weights/dist
mkdir -p "$linear" "$fasttext"
cp "$out/linear.bin" training-data/CREDITS.txt "$linear/"
cp "$out/lid.176.ftz" "$fasttext/"

for model in linear lingua fasttext; do
    wasm-pack build "crates/ns_language_classifier_$model" --target web \
        --out-dir "../../packages/ns-language-classifier-$model/dist" \
        --out-name "$model" --no-pack --no-opt --release --locked
    # All three chat adapters embed shared vocabulary and transliteration hints.
    cp training-data/CREDITS.txt "packages/ns-language-classifier-$model/dist/CREDITS.txt"
done
