#!/bin/sh
# Use separate, disjoint corpora for estimating confidence and selecting cutoffs.
set -eu
cd "$(dirname "$0")/.."
out=${CARGO_TARGET_DIR:-target}
mkdir -p target/chat-sources
fetch_source() {
    if [ ! -f "target/chat-sources/$1" ]; then
        curl -fLsS --retry 2 "$2" -o "target/chat-sources/$1.part"
        mv "target/chat-sources/$1.part" "target/chat-sources/$1"
    fi
}
fetch_source oasst2.gz https://huggingface.co/datasets/OpenAssistant/oasst2/resolve/179dd21fc55192153d94adb0e0ce8f69e222bf75/2023-11-05_oasst2_all.messages.jsonl.gz
fetch_source massive.tar.gz https://amazon-massive-nlu-dataset.s3.amazonaws.com/amazon-massive-dataset-1.1.tar.gz
python3 -B scripts/evaluation_data.py
./scripts/fetch-fasttext.sh
cargo run --locked -p ns_language_classifier_linear_train -- --output "$out/linear.bin"
for split in calibration validation; do
    cargo run --locked --release -p ns_language_classifier_eval --features references -- \
        "target/evaluation/$split.json" --linear "$out/linear.bin" --references "$out/lid.176.ftz" \
        --counts "target/evaluation/$split-counts.json" > "target/evaluation/$split.log"
done
python3 -B scripts/calibrate.py
