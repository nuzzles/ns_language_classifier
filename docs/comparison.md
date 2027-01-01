# Comparing Netspeak chat decisions

Run the native comparison after building all [browser packages](#browser-packages).

```sh
cargo run --locked --release -p ns_language_classifier_eval --features references -- \
  apps/ns_language_classifier_eval/challenge.json --references target/lid.176.ftz
```

The [fastText lid.176 model](https://fasttext.cc/docs/en/language-identification.html) is licensed under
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

The 116 synthetic chat cases include 32 messages that require review.
Even perfect routing gives 72.41% local coverage on this set. Compare
the decisions and coverage together. Public language tags can be noisy.

A false block includes a message that should have gone to review. A wrong-language
send is an allow where the policy required a block. Missed reviews include both
blocks and sends that skipped a required review. These counts can overlap.
**Correct for every target** requires the right action for English, French and
Persian learners on the same message. Confusing English with Persian can still
give a French learner the right prompt. Exact label and reason is a separate diagnostic.

## How confidence works

Burn linear checks word votes against a second set of language
patterns. An adjacent pair such as `avec vous` can reveal a switch to French
even when the detector misses both individual votes. Repeated words only
contribute spelling evidence once. For a spelling check, sum the scores of
three-character fragments for eleven languages. The winning language must
outscore its nearest rival by a minimum total and average margin. Persian
requires a wider average lead because Arabic and Urdu share many spellings.

Calibration groups messages by detector, predicted language and strength of
evidence. A distinctive greeting, a supported phrase, a clear spelling
lead or a confirming message score can put a prediction in the strongest group. Strong contradictory
evidence or sparse word coverage sends predictions to the weak group.
The remaining groups have one, two, three to four, or five or more winning
votes. The external detectors use the baseline vocabulary and vote groups.

Count language matches on 6,551 calibration messages. Add one match and one
miss to each group to avoid treating a tiny perfect sample as certainty.
For example, 522 matches in 522 cases give 523/524, or 99.80% after truncation
to basis points. This estimates group accuracy on the calibration mix.
Short chat can behave quite differently.

On 6,733 separate validation messages, choose the lowest available cutoff
for each action that reaches the precision goal for **each** learning language
with at least 100 scored actions apiece. The floors are 95% for allowing and
98% for blocking. A missing cutoff means review. Validation precision is an
observed proportion. Even zero mistakes in 100 blocks gives little evidence
about a one-in-a-thousand error rate.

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
  emojis and slang.
- [Finglish and slang](../apps/ns_language_classifier_eval/slang.json) includes
  36 messages in romanized Persian and 56 other cases, including mixed
  language, shorthand and lookalikes. These are hand-written regression
  examples. Select this set in Eval or Comparison, or pass its path to the
  native evaluator in place of `challenge.json`.
- [Explicit slang](../apps/ns_language_classifier_eval/explicit.json) covers
  30 Finglish messages and 50 cases across Persian script, English, French,
  mixed text, shorthand and lookalikes. This hand-written set checks language
  decisions separately from moderation. The OpenAssistant sample excludes
  messages flagged as inappropriate, so it cannot measure this reliably.

Normalized duplicate messages are excluded across the five synthetic sets
and public splits. The evaluation messages stay out of the fitting data.

Public language tags supply proxy labels. No one adjudicated these messages
against Netspeak's send policy. None of these results establish production
accuracy. For the next round, collect consented, de-identified game chat,
ask bilingual reviewers to agree on actions and split by player and
conversation. Keep a fresh final set untouched through model selection.
See [reproduction steps](development.md#evaluation-data).

## How chat labels work

Each model scores words. Burn linear hashes fragments into 131,072 rows and whole words into a separate
131,072 rows. Each word contributes its own row six times, so even a short word
like “je” has evidence beyond its few fragments. The classifier checks the gap
between its two highest scores. Use matching NSLIN005 weights.

Burn also learns a second table with 65,536 rows from complete messages.
It scores distinct words, character fragments and pairs of consecutive
words in first-occurrence order. An extra column represents unsupported
languages. It competes with English, French and Persian during scoring.
It cannot issue a language hint.

To strengthen a vote the message needs two distinct words, a matching
dictionary cue, and no conflicting phrase, spelling or unsupported evidence.
The winning language must lead every competitor by at least two score units
when all votes agree, or six when they disagree. These are raw score gaps.
The [calibration step](#how-confidence-works) estimates confidence separately.

The [shared vocabulary](../training-data/README.md) flags words from seven
other languages and marks overlaps. For example, the word “will” can be German
or English. It cannot by itself turn a German sentence into a mixed one. Common
names and borrowings such as “volume” are neutral.

All four modes also check for Persian written in Latin letters (Finglish).
A distinctive spelling like `khoobi` works alone, even with emphasis such
as `khoooobi`. Weaker spellings need distinct supporting words, and the
rule must account for every word after removing shorthand. For example,
`dmt grm gg` qualifies, `salam salam` stays ambiguous, and `bonjour chetori`
goes to review. These hints are separate from the model's word votes.

Lingua 1.8.0 uses confidence across three languages. fastText 0.8.1 uses the
176-language ranking or the best supported result, with the full message
helping resolve short words. Weak evidence can abstain.

The shared Rust rules combine those votes. For example, English and French
votes in `Je suis very tired` give `Ambiguous(MixedText)`. In longer messages,
a six-to-one English or French majority can outweigh weak conflicting
votes. This requires at least six winning votes covering at least half the
eligible words. With supporting phrase evidence, Netspeak can accept a
three-to-one ratio while retaining the six-vote minimum. A confirming message
score permits a three-to-one ratio with at least three winning votes. A Persian vote,
unsupported evidence or a distinctive minority word prevents this override.

For Netspeak, a minority word also wins a review if it matches the
[chat or language-specific vocabulary](../training-data/README.md#word-pairs-and-competing-spellings)
or its spelling strongly favors that language. For example, in
`écoute take my spot`, the English votes cannot erase the French request.
The scores measure each model together with these chat rules.

## Browser packages

Run `pnpm build:wasm --release --all` after installing the
[development tools](development.md#running-locally). This trains the
linear model and verifies the fastText download with SHA-256.

| Package | [Direct WASM handle](development.md#using-a-wasm-handle-directly) | Data |
| --- | --- | --- |
| ns-language-classifier | `NetspeakClassifierLinear(weights)` | ns-language-classifier-weights/linear.bin |
| ns-language-classifier-lingua | `LinguaClassifier()` | Embedded in its WASM |
| ns-language-classifier-fasttext | `FastTextClassifier(weights)` | ns-language-classifier-fasttext-weights/lid.176.ftz |

Every handle and cached loader returns the same chat prediction shape from
`predict(text)`. Votes follow English, French, Persian order. Pass `true`
as the second argument to fastText to restrict its ranking to those languages.
Serve each separate file under `/ns-language-classifier/` or pass a trusted
`weightsUrl`. Include the weight packages' credits when distributing the files.

## Performance

[Comparison](https://nuzzles.github.io/ns_language_classifier/?comparison) runs
ten warm passes over the selected set plus five 280-character probes. The peak
budget is one 120 FPS frame (8.33 ms). The combined peak includes all four
synchronous calls. Profile rendering and game logic alongside inference on
your slowest target device. Move inference to a worker if frame times suffer.

Startup measures wall time from the first request to a usable model. Downloads
and compilation overlap. The page shows Brotli quality 11 sizes measured at
build time. Actual transfers depend on the server. Cross-origin servers must
set `Timing-Allow-Origin` for detailed network timings.
