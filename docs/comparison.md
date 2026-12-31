# Comparing Netspeak chat decisions

Run `./scripts/compare-detectors.sh` on macOS or Linux with Rust, curl and
shasum installed. It trains the linear model, downloads and checks the
[fastText lid.176.ftz model](https://fasttext.cc/docs/en/language-identification.html)
and runs the release evaluator with the optional `references` feature.
The 938,013-byte fastText model is licensed under
[CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
The build copies it to a separate weight package. No evaluation messages leave the machine.

## Send decisions

Each classifier predicts a label without knowing what the player is learning.
Rust callers use `prediction.decision(target)`. JavaScript callers use
`decide(prediction, target)`. Both require the full prediction. Chat and Eval
use the same confidence thresholds. The playground simulates each action
locally and never calls a translation service.

| Label | Meaning | Action |
| --- | --- | --- |
| Language | English, French or Persian | Allow the target language. Block other supported languages and prompt the player to switch. |
| Transliteration | Currently Persian written in Latin letters | Apply the same rule to the underlying language. |
| Unintelligible | Non-linguistic content or recognized shorthand | Allow for any learner. |
| Ambiguous | Mixed languages or too little context | Review with the translation service. |
| Unknown | Unsupported or unidentified language | Review with the translation service. |

Shorthand like `gg` contributes no language vote. In `gg bien joué` the
remaining words determine the language. Netspeak sends a language prediction
for review if its score or threshold is missing, or if the score falls below
the threshold for its action. The underlying
label stays visible. Transliteration, shorthand, non-linguistic, ambiguous and
unknown labels keep their rule-based decisions and have no confidence score.

## Chat results

[Eval](https://nuzzles.github.io/ns_language_classifier/?evaluation) starts
with synthetic game chat. Select a chart row for errors,
per-action precision and recall, and estimated versus observed language accuracy.

The goals are at least 99% accuracy on local decisions, at least 99.9% precision
on blocks and at least 90% coverage (at most 10% review). A correct review
helps three-way accuracy. It earns no local decisions. A needless review hurts
three-way accuracy and coverage. If a model never blocks, its block precision
is undefined.

These results are for French learners.

| Data set | Model | Correct local decisions | Local coverage | Correct blocks | Three-way accuracy |
| --- | --- | ---: | ---: | ---: | ---: |
| Game chat | N-gram | 71/71 (100%) | 61.21% | 38/38 | 88.79% |
| Game chat | Burn linear | 71/71 (100%) | 61.21% | 38/38 | 88.79% |
| OpenAssistant | N-gram | 7,960/7,960 (100%) | 79.60% | 7,292/7,292 | 91.60% |
| OpenAssistant | Burn linear | 7,957/7,957 (100%) | 79.57% | 7,310/7,310 | 91.57% |
| MASSIVE | N-gram | 2,718/2,718 (100%) | 90.60% | 1,876/1,876 | 90.60% |
| MASSIVE | Burn linear | 2,705/2,705 (100%) | 90.17% | 1,879/1,879 | 90.17% |
| Short dialogue | N-gram | 3,709/3,709 (100%) | 74.18% | 2,496/2,496 | 84.18% |
| Short dialogue | Burn linear | 3,696/3,697 (99.97%) | 73.94% | 2,509/2,510 | 83.92% |
| Dialogue audit | N-gram | 3,753/3,757 (99.89%) | 75.14% | 2,556/2,559 | 85.06% |
| Dialogue audit | Burn linear | 3,747/3,751 (99.89%) | 75.02% | 2,569/2,572 | 84.94% |

On the 116 chat cases, both models went from 41 correct local decisions in
42 attempts to 71 in 71. They handled 71 of the 84 eligible messages locally
(84.52%) and deferred 13 unnecessarily. The other 32 require review, so
perfect routing gives 72.41% local coverage. OpenAssistant also has a ceiling
of 88%. Only MASSIVE met all the targets in this run.

The dialogue audit used a fresh sample after model selection. Both models
missed the block precision goal with three false blocks apiece (99.88%).
The source tags describe the subtitle track. Some lines contain a quoted
title or a person's name. We kept the original tags and counted the errors.
Use new player data for the next independent test.

A false block includes a message that should have gone to review. A wrong-language
send is an allow where the policy required a block. Missed reviews include both
blocks and sends that skipped a required review. These counts can overlap.
**Correct for every target** requires the right action for English, French and
Persian learners on the same message. Confusing English with Persian can still
give a French learner the right prompt. Exact label and reason is a separate diagnostic.

## How confidence works

The Netspeak models check word votes against a second set of language
patterns. An adjacent pair such as `avec vous` can reveal a switch to French
even when the detector misses both individual votes. Repeated words only
contribute spelling evidence once. For a spelling check, sum the scores of
three-character fragments for eleven languages. The winning language must
outscore its nearest rival by a minimum total and average margin. Persian
requires a wider average lead because Arabic and Urdu share many spellings.

Calibration groups messages by detector, predicted language and strength of
evidence. A distinctive greeting, a supported phrase or a clear lead on
spelling can put a prediction in the strongest group. Strong contradictory
evidence or sparse word coverage sends predictions to the weak group.
The remaining groups have one, two, three to four, or five or more winning
votes. The external detectors use the baseline vocabulary and vote groups.

Count language matches on 6,551 calibration messages. Add one match and one
miss to each group to avoid treating a tiny perfect sample as certainty.
For example, 528 matches in 528 cases give 529/530, or 99.81% after truncation
to basis points. This estimates group accuracy on the calibration mix.
Short chat can behave quite differently.

On 6,733 separate validation messages, choose the lowest available cutoff
for each action that reaches the precision goal for **each** learning language
with at least 100 scored actions apiece. The floors are 95% for allowing and
98% for blocking. A missing cutoff means review. Validation precision is an
observed proportion. Even zero mistakes in 100 blocks gives little evidence
about a one-in-a-thousand error rate.

## Choosing the thresholds

We tested language-specific words, adjacent pairs, spelling margins,
quantization and several rules for mixed messages. The table shows validation
for a French learner. The [switch check](../scripts/detectors.test.mjs) uses 80 deliberately mixed short
messages for development. They share templates and count separately from
the 6,733 validation messages.

| N-gram variant | Local decisions | False blocks | Switches reviewed |
| --- | ---: | ---: | ---: |
| Three votes with a supporting phrase | 5,130 | 2 | 24/80 |
| Require six votes | 4,999 | 1 | 71/80 |
| Protect strong minority words, minimum three votes | 5,009 | 2 | 80/80 |
| Protect strong minority words, minimum six votes | 4,907 | 1 | 80/80 |

We kept the six-vote minimum to avoid an extra false block. Both final
models also reviewed all 160 longer switch examples used for development.
These checks exercise a known failure mode. They cannot estimate how often
players switch languages or how well the rule generalizes.

## Evaluation sources

- [OpenAssistant 2](https://huggingface.co/datasets/OpenAssistant/oasst2/tree/179dd21fc55192153d94adb0e0ce8f69e222bf75)
  (Apache 2.0) provides reviewed human messages of 1–280 characters.
  The extraction filters flagged messages, prefers prompts, takes one message
  per conversation tree and assigns each author to one split. The final sample
  has 7,957 English, 804 French, 39 Persian and 1,200 unsupported messages.
  The unsupported group alone requires 12% review.
- [Amazon MASSIVE 1.1](https://github.com/alexa/massive) (CC BY 4.0)
  provides assistant commands. Only its training partition contributes to
  the [training vocabulary](../training-data/README.md). Development translations
  stay together by utterance ID for calibration and validation. The test sample
  uses 1,000 commands per supported language. Speaker identities are unavailable.
- [OPUS OpenSubtitles 2018](https://opus.nlpl.eu/OpenSubtitles/v2018/corpus)
  supplies short dialogue. Each source contributes a checksum-verified
  prefix of up to 2 MiB. Development uses the first quarter and evaluation uses the
  last quarter. The audit uses the second quarter after removing duplicates
  from all previous splits. Each split contains 1,500 lines per supported language plus
  100 each for Spanish, German, Arabic, Urdu and Portuguese. Lines have two
  to ten whitespace-separated tokens and a majority of letters in the expected
  script. A subtitle file can contain untranslated lines, and the flat files
  lack speaker and film IDs. The snapshots contain counts only.
- The [game chat challenge](../apps/ns_language_classifier_eval/challenge.json)
  covers mixed messages, unsupported languages, shorthand, transliteration,
  emojis and slang. Normalized duplicate messages are excluded across the
  three synthetic sets and public splits. The older development and regression
  examples are outside the fitting data.

Public language tags supply proxy labels. No one adjudicated these messages
against Netspeak's send policy. None of these results establish production
accuracy. For the next round, collect consented, de-identified game chat,
ask bilingual reviewers to agree on actions and split by player and
conversation. Keep a fresh final set untouched through model selection.
See [reproduction steps](development.md#evaluation-data).

## How chat labels work

Each model scores words. N-gram uses a unique dictionary match directly,
ignores shared words and scores unseen words by their character fragments.
Burn linear hashes fragments into 131,072 rows and whole words into a separate
131,072 rows. Each word contributes its own row six times, so even a short word
like “je” has evidence beyond its few fragments. The classifier checks the gap
between its two highest scores. Use matching NSLIN004 weights.

The [shared vocabulary](../training-data/README.md) flags words from seven
other languages and marks overlaps. For example, the word “will” can be German
or English. It cannot by itself turn a German sentence into a mixed one. Common
names and borrowings such as “volume” are neutral.

Lingua 1.8.0 uses confidence across three languages. fastText 0.8.1 uses the
176-language ranking or the best supported result, with the full message
helping resolve short words. Weak evidence can abstain.

The shared Rust rules combine those votes. For example, English and French
votes in `Je suis very tired` give `Ambiguous(MixedText)`. In longer messages,
a six-to-one English or French majority can outweigh weak conflicting
votes. This requires at least six winning votes covering at least half the
eligible words. With supporting phrase evidence, Netspeak can accept a
three-to-one ratio while retaining the six-vote minimum. A Persian vote,
unsupported evidence or a distinctive minority word prevents this override.

For Netspeak, a minority word also wins a review if it matches the
[chat or language-specific vocabulary](../training-data/README.md#word-pairs-and-competing-spellings)
or its spelling strongly favors that language. For example, in
`écoute take my spot`, the English votes cannot erase the French request.
The scores measure each model together with these chat rules.

## Browser packages

Run `pnpm build:wasm --release` followed by `pnpm build:detectors` after installing
the [development tools](development.md#running-locally). The second command
trains the linear model locally and verifies the fastText download with SHA-256.
The workspace packages each export a cached `loadClassifier()` with the same
[initialization timings](development.md#using-the-packages).

| Package | [Direct WASM handle](development.md#using-a-wasm-handle-directly) | Data |
| --- | --- | --- |
| ns-language-classifier | `NetspeakClassifierNgram(weights)` | ns-language-classifier-weights/ngram.bin |
| ns-language-classifier-linear | `NetspeakClassifierLinear(weights)` | ns-language-classifier-linear-weights/linear.bin |
| ns-language-classifier-lingua | `LinguaClassifier()` | Embedded in its WASM |
| ns-language-classifier-fasttext | `FastTextClassifier(weights)` | ns-language-classifier-fasttext-weights/lid.176.ftz |

On each direct handle, `predict(text)` returns a chat prediction. Linear,
Lingua and fastText also expose `detect(text)` for the ISO language code.
Pass `true` as the second argument to either fastText method to restrict
it to Netspeak’s three languages.

Serve the separate files under `/ns-language-classifier/` or pass a trusted
`weightsUrl`. Include each weight package’s credits when distributing its data.
The cached loaders expose chat predictions as `predictChat`, with votes in
English, French, Persian order. Their existing `predict` methods still return
an ISO code for linear, Lingua and fastText, and a chat prediction for N-gram.

```ts
import { decide } from "ns-language-classifier/policy";
import { loadClassifier } from "ns-language-classifier-fasttext";

const model = await loadClassifier();
const prediction = model.predictChat("Je suis very tired", true);
// { kind: "ambiguous", value: "mixed_text" }
decide(prediction, "french"); // "review"
decide(model.predictChat("gg wp"), "french"); // "allow"
```
