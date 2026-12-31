# Comparing language detectors

Run `./scripts/compare-detectors.sh` on macOS or Linux with Rust, curl and
shasum installed. It trains the linear model, downloads and checks the
[fastText lid.176.ftz model](https://fasttext.cc/docs/en/language-identification.html)
and runs the release evaluator with the optional `references` feature.
The 938,013-byte fastText model is licensed under
[CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
The build copies it to a separate weight package. No evaluation messages leave the machine.

## Single-language results

The [held-out set](../apps/ns_language_classifier_eval/holdout.json) has
32 messages in each supported language. These results use Lingua 1.8.0
and the Rust fasttext 0.8.1 implementation. Every detector gets the same
raw text. Missing or other labels count as misses.

| Detector | English | French | Persian | Total | Warm p50 | Warm p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Count model with chat rules | 26 | 25 | 32 | 83/96 | 4.50 µs | 7.88 µs |
| Burn linear | 31 | 29 | 32 | 92/96 | 1.42 µs | 3.00 µs |
| Lingua, three languages | 32 | 30 | 32 | 94/96 | 10.42 µs | 22.79 µs |
| fastText, all 176 | 26 | 30 | 30 | 86/96 | 1.71 µs | 3.12 µs |
| fastText, best of three | 29 | 30 | 32 | 91/96 | 7.79 µs | 15.79 µs |

The final row selects the first English, French or Persian result in the full
fastText ranking. Fetching that ranking costs more than asking for one winner.
Lingua uses its standard accuracy mode with only the three target languages.
Timings come from one native release run on an Apple M1 Max, scoring each
message 20 times after a warm-up pass. They exclude model loading and training.

Lingua led by two examples over the linear classifier. That gap is small on
this sample. The comparison excludes 56 mixed, ambiguous and other cases.
For example, the count model abstained seven times and labeled six messages
mixed on the 96-message subset. Forcing a language can improve this score
while hurting the chat experience. Evaluate those behaviors before switching
the playground to another model.

## Browser packages

Run `pnpm build:wasm --release` followed by `pnpm build:detectors` after installing
the [development tools](development.md#running-locally). The second command
trains the linear model locally and verifies the fastText download with SHA-256.
The workspace packages each export a cached `loadClassifier()` with the same
[initialization timings](development.md#using-the-packages).

| Package | Data | Output |
| --- | --- | --- |
| ns-language-classifier | ns-language-classifier-weights/ngram.bin | Chat label, votes and word count |
| ns-language-classifier-linear | ns-language-classifier-linear-weights/linear.bin | en, fr, fa |
| ns-language-classifier-lingua | Embedded in its WASM | en, fr, fa |
| ns-language-classifier-fasttext | ns-language-classifier-fasttext-weights/lid.176.ftz | One of 176 codes or best of three |

Serve the separate files under `/ns-language-classifier/` or pass a trusted
`weightsUrl`. Include each weight package’s credits when distributing its data.
Only the original classifier provides votes. The other detectors can return
`undefined` when they abstain.

```ts
import { loadClassifier } from "ns-language-classifier-fasttext";

const model = await loadClassifier();
model.predict("Hola mundo, ¿cómo estás?");       // es
model.predict("Hola mundo, ¿cómo estás?", true); // best of en, fr, fa
```
