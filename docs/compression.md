# WASM and weight compression

Run `pnpm bench:compression` from the repository root for gzip and Brotli
sizes in bytes. Add `--wasm-opt` with Binaryen on PATH to compare two compiler
settings. The script rebuilds release WASM, verifies the checked-in weights,
round-trips every encoding and compares the optimized modules' predictions
and trigrams with the original on all 360 synthetic messages.

| Asset | Raw | gzip 9 | Brotli 5 | Brotli 11 |
| --- | ---: | ---: | ---: | ---: |
| Weights | 2,884,963 | 676,446 | 642,417 | 534,127 |
| Release WASM | 353,320 | 162,211 | 149,320 | 129,349 |
| WASM with Binaryen -Oz | 336,193 | 161,598 | 148,405 | 134,104 |
| WASM with Binaryen -O3 | 337,435 | 161,616 | 148,697 | 132,547 |

These local results use Rust 1.98.1, wasm-pack 0.14.0 and Binaryen 131.
The N-gram assets total 3,238,283 bytes raw and 663,476 bytes with
Brotli 11. That saves 79.5%. Both additional compiler passes increased
the Brotli size.

Burn linear uses 597,067 bytes with Brotli 11. Rounding the 786,432 learned
coefficients to signed bytes saves 2,359,292 raw bytes after accounting for
the scale. The 8-bit version made the same validation decisions as the
higher-precision trials. Both models include word pairs, language switch
flags and spelling scores in their weight files.

Keep the release build and serve both files with HTTP compression. Browsers
decompress them automatically and can still stream WASM compilation.
The 1 MB budget applies to one model's compressed WASM and weights.
The playground fetches all models for comparison, with one shared fastText
download. The full set totals 9.57 MB at Brotli 11, mostly Lingua.
Check the actual response sizes in the Comparison detail view.
