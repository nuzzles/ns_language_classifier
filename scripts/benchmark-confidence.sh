#!/bin/sh
# Run after freezing the model and cutoffs. Only aggregated counts leave target/.
set -eu
cd "$(dirname "$0")/.."
out=${CARGO_TARGET_DIR:-target}
app=apps/ns_language_classifier_eval
python3 -B scripts/dialogue_data.py
python3 -B scripts/dialogue_data.py --audit
for split in conversations commands dialogue dialogue-audit; do
    cargo run --locked --release -p ns_language_classifier_eval --features references -- \
        "target/evaluation/$split.json" --linear "$out/linear.bin" --references "$out/lid.176.ftz" \
        --counts "$app/$split-counts.json"
done
cargo run --locked --release -p ns_language_classifier_eval --features references -- \
    "$app/challenge.json" --linear "$out/linear.bin" --references "$out/lid.176.ftz" \
    --counts target/evaluation/challenge-counts.json
