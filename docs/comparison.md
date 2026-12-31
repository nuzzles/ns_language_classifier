# Comparing Netspeak chat hints

Run `./scripts/compare-detectors.sh` on macOS or Linux with Rust, curl and
shasum installed. It trains the linear model, downloads and checks the
[fastText lid.176.ftz model](https://fasttext.cc/docs/en/language-identification.html)
and runs the release evaluator with the optional `references` feature.
The 938,013-byte fastText model is licensed under
[CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
The build copies it to a separate weight package. No evaluation messages leave the machine.

## Chat results

The [held-out set](../apps/ns_language_classifier_eval/holdout.json) contains
152 synthetic messages across ten labels. A correct answer must match the exact
label. A wrong hint means the model offered English, French or Persian when a
different answer was expected, including cases like shorthand or mixed chat.

| Model | Correct | Wrong hints / shown | Warm p50 | Warm p95 |
| --- | ---: | ---: | ---: | ---: |
| N-gram | 122/152 | 8/91 | 4.58 µs | 9.29 µs |
| Burn linear | 112/152 | 16/95 | 2.38 µs | 5.71 µs |
| Lingua | 116/152 | 9/90 | 10.42 µs | 35.38 µs |
| fastText, all 176 | 109/152 | 9/82 | 5.29 µs | 12.33 µs |
| fastText, best of three | 114/152 | 13/90 | 5.33 µs | 12.46 µs |

The count model caught seven of eight mixed messages, but ten of its 17
mixed predictions were false alarms. All five modes missed every held-out
transliteration. The shared rule requires at least two known romanized Persian
words and a majority of the message. Its small vocabulary limits coverage.
See [Evaluation](https://nuzzles.github.io/ns_language_classifier/?evaluation)
for individual mistakes. This small sample cannot predict live chat accuracy.

Native release timings come from one Apple M1 Max run with 20 passes after
warm-up. They exclude loading and training.

## How chat labels work

Each model scores words. The count model uses its archived vocabulary and
character counts. Burn linear checks the gap between its two highest scores.
Lingua 1.8.0 uses confidence across three languages. fastText 0.8.1 uses the
176-language ranking or the best supported result, with the full message
helping resolve short words. Weak evidence can abstain.

The shared Rust rules combine those votes. For example, English and French
votes in `Je suis very tired` give `mixed`. A message like `gg wp` can be
recognized as `shorthand` before scoring any words. The other labels are
`english`, `french`, `persian`, `ambiguous`, `non_linguistic`,
`possible_transliteration`, `unsupported` and `unknown`. These scores measure
each model together with its chat rules. The underlying models were never
trained on ten classes.

## Browser packages

Run `pnpm build:wasm --release` followed by `pnpm build:detectors` after installing
the [development tools](development.md#running-locally). The second command
trains the linear model locally and verifies the fastText download with SHA-256.
The workspace packages each export a cached `loadClassifier()` with the same
[initialization timings](development.md#using-the-packages).

| Package | Data |
| --- | --- |
| ns-language-classifier | ns-language-classifier-weights/ngram.bin |
| ns-language-classifier-linear | ns-language-classifier-linear-weights/linear.bin |
| ns-language-classifier-lingua | Embedded in its WASM |
| ns-language-classifier-fasttext | ns-language-classifier-fasttext-weights/lid.176.ftz |

Serve the separate files under `/ns-language-classifier/` or pass a trusted
`weightsUrl`. Include each weight package’s credits when distributing its data.
Every package exposes `predictChat` with the same label, word count and votes
in English, French, Persian order. Existing `predict` methods remain available.

```ts
import { loadClassifier } from "ns-language-classifier-fasttext";

const model = await loadClassifier();
model.predictChat("gg wp").label;             // shorthand
model.predictChat("Je suis very tired", true).label; // mixed, best of three
```
