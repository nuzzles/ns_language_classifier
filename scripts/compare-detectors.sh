#!/bin/sh
# The fastText model is a separate CC BY-SA 3.0 download. Keep it out of Git.
set -eu
cd "$(dirname "$0")/.."
out=${CARGO_TARGET_DIR:-target}
mkdir -p "$out"
file="$out/lid.176.ftz"
digest=8f3472cfe8738a7b6099e8e999c3cbfae0dcd15696aac7d7738a8039db603e83
if [ ! -f "$file" ]; then
    tmp=$(mktemp "$out/lid.176.XXXXXX")
    trap 'rm -f "$tmp"' EXIT
    curl -fsSL https://dl.fbaipublicfiles.com/fasttext/supervised-models/lid.176.ftz -o "$tmp"
    printf '%s  %s\n' "$digest" "$tmp" | shasum -a 256 -c -
    mv "$tmp" "$file"
fi
printf '%s  %s\n' "$digest" "$file" | shasum -a 256 -c -
cargo run --locked --release -p ns_language_classifier_linear_train -- --output "$out/linear.bin"
cargo run --locked --release -p ns_language_classifier_eval --features references -- \
    --holdout --linear "$out/linear.bin" --references "$file"
