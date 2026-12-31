#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

profile=--dev
all=false
check=false
for arg in "$@"; do
    case "$arg" in
        --all) all=true ;;
        --release) profile=--release ;;
        --check) profile=--release; check=true ;;
        *) echo "Usage: $0 [--all] [--release|--check]" >&2; exit 1 ;;
    esac
done
if [ "$profile" = --dev ]; then export CARGO_PROFILE_DEV_DEBUG=0; fi

# Like Netspeak's party package, build out of sight of the running dev server.
# Move files only after wasm-pack, the weight check and TypeScript all succeed.
package_model() (
    crate=$1
    pkg=packages/ns-language-classifier$2
    name=$3
    weights=${4-}
    work=$(mktemp -d "$pkg/.build-XXXXXX")
    trap 'rm -rf "$work"' EXIT
    mkdir -p "$work/dist"
    cp -R "$pkg/src" "$pkg/package.json" packages/tsconfig.json "$work/"
    wasm-pack build "$crate" --target web --out-name "$name" --out-dir "../../$work/dist" \
        --no-pack --no-opt "$profile" --locked
    cp training-data/CREDITS.txt "$work/dist/"
    if [ -n "$weights" ]; then
        file=$(basename "$weights")
        cp "$weights" "$work/$file"
        node scripts/model-assets.mjs "$work" "$file"
    fi
    "$pkg/node_modules/.bin/tsc" -p "$work" --rootDir "$work/src"
    if [ -n "$weights" ]; then
        mkdir -p "$pkg-weights/dist"
        if [ "$name" != fasttext ]; then cp training-data/CREDITS.txt "$pkg-weights/dist/"; fi
        mv "$work/$file" "$pkg-weights/dist/"
    fi
    mkdir -p "$pkg/dist"
    for file in "$work/dist"/*; do mv "$file" "$pkg/dist/"; done
)

if "$check"; then
    cargo test --locked -p ns_language_classifier_ngram_train --test weights committed_weights_match_the_training_data
else
    pnpm train
fi
package_model apps/ns_language_classifier "" classifier crates/ns_language_classifier_n_gram/ngram.bin
if "$all"; then
    out=${CARGO_TARGET_DIR:-target}
    ./scripts/fetch-fasttext.sh
    cargo run --locked -p ns_language_classifier_linear_train -- --output "$out/linear.bin"
    package_model crates/ns_language_classifier_linear -linear linear "$out/linear.bin"
    package_model crates/ns_language_classifier_lingua -lingua lingua
    package_model crates/ns_language_classifier_fasttext -fasttext fasttext "$out/lid.176.ftz"
fi
