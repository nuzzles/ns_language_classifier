# WASM and weight compression

Run `pnpm bench:compression` from the repository root for gzip and Brotli
sizes in bytes. Add `--wasm-opt` with Binaryen on PATH to compare two compiler
settings. The script rebuilds release WASM, verifies the checked-in weights,
round-trips every encoding and compares the optimized modules' predictions
and trigrams with the original on all 244 messages.

| Asset | Raw | gzip 9 | Brotli 5 | Brotli 11 |
| --- | ---: | ---: | ---: | ---: |
| Weights | 841,959 | 139,149 | 125,120 | 103,179 |
| Release WASM | 225,396 | 105,733 | 97,510 | 82,440 |
| WASM with Binaryen -Oz | 219,771 | 105,839 | 97,853 | 82,442 |
| WASM with Binaryen -O3 | 220,187 | 105,860 | 97,855 | 81,971 |

These local results use Rust 1.98.1, wasm-pack 0.14.0 and Binaryen 131.
The two release assets total 1,067,355 bytes raw and 185,619 bytes with
Brotli 11. That saves 82.6%. The best additional compiler pass saves only
469 bytes under Brotli 11 and slightly increases the gzip size.

Keep the release build and serve both files with HTTP compression. Browsers
decompress them automatically and can still stream WASM compilation.
GitHub Pages chose gzip for both in a request accepting gzip and Brotli.
The observed response bodies totaled 252,552 bytes. Toolchains, CDN settings
and cached responses can change the numbers. Check [Comparison](https://nuzzles.github.io/ns_language_classifier/?comparison) for your session.
