# Training data

Burn learns from words and whole messages. The language codes are `en` for English,
`fr` for French and `fa` for Persian. Evaluation messages stay in
[`apps/ns_language_classifier_eval`](../apps/ns_language_classifier_eval).

| Location | Contents |
| --- | --- |
| [curated/messages](curated/messages) | Hand-written short game chat for whole-message training |
| [generated/messages](generated/messages) | Short MASSIVE training requests in eleven languages |
| [curated/chat](curated/chat) | Game and chat words that teach the model a language |
| [curated/rules](curated/rules) | Neutral words, shorthand, romanized Persian and unsupported vocabulary |
| [curated/rules/anchors](curated/rules/anchors) | Words that strengthen an existing vote for the same language |
| [generated/tatoeba](generated/tatoeba) | Frequent words and extra English and French spellings |
| [generated/massive](generated/massive) | Everyday vocabulary from voice assistant requests |
| [generated/rules](generated/rules) | Shared words, transliteration hints and evidence for unsupported languages |
| `generated/context.bin` | Word pairs, spelling patterns and cues for language switches |

Edit files under `curated/` by hand. Keep one lowercase word per line, sorted
and unique within each file. In `curated/messages/`, use one message per line. For example, add a French game term to
[`chat/fr.txt`](curated/chat/fr.txt). The trainer counts it once even if it
also occurs in a generated list. No private conversations were used.

Run `pnpm train` to rebuild the linear weights offline. Changes to chat words, romanized Persian or
unsupported words can affect the generated lists. Follow the
[regeneration steps](#regenerate-the-data) when updating those inputs.

## Whole messages

The [extractor](../scripts/message_data.py) samples 3,500 requests per
supported language from the MASSIVE 1.1 training partition. Another 650
each from Arabic, Urdu, German, Spanish, Italian, Portuguese, Dutch and
Turkish teach the model when other languages are plausible. We remove
annotated slots, keep three to twelve words and discard duplicate and
ambiguous messages. The resulting 15,700 normalized requests are adaptations
under CC BY 4.0. See the [credits](CREDITS.txt).

Each supported language also has 32 hand-written game messages. These
give the trainer examples of informal spelling and game vocabulary.
The public requests are voice commands, so this mix is still a poor
proxy for the distribution of live chat.

## Base vocabulary

`generated/tatoeba/en.txt` and `generated/tatoeba/fr.txt` contain the 3,000 most frequent matching word forms
from each of the [English](https://downloads.tatoeba.org/exports/per_language/eng/eng_sentences_CC0.tsv.bz2)
and [French](https://downloads.tatoeba.org/exports/per_language/fra/fra_sentences_CC0.tsv.bz2)
Tatoeba **CC0** exports dated 26 December 2026. Only the CC0 subsets were used.
See [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

`generated/tatoeba/fa.txt` contains the 3,000 most frequent normalized Persian word forms from
32,091 sentences in the [detailed Persian export](https://downloads.tatoeba.org/exports/per_language/pes/pes_sentences_detailed.tsv.bz2)
of 26 December 2026. This source is licensed under
[CC BY 2.0 FR](https://creativecommons.org/licenses/by/2.0/fr/).
Keep [the contributor credits](CREDITS.txt) with the vocabulary and weights.
The weights package copies this notice into the same directory as the model.
The project's code licenses apply separately.

The extracted lists are checked in for offline training. Upstream links
rotate. The scripts verify the original SHA-256 hashes and reject changed
snapshots. For a refresh, verify the licenses, update the hashes and date,
regenerate the data and re-evaluate.

## Conversation supplements

The trainer also reads 2,332 supplemental word forms from the
English, French and Persian training splits of [Amazon MASSIVE 1.1](https://github.com/alexa/massive)
(CC BY 4.0, based on SLURP). These are short voice assistant requests.
They cover everyday language, but do not establish accuracy on game chat.
The language lists omit annotated slots, single occurrences and words
that appear over ten times more often in a different locale. The hand-written
chat lists take priority over borrowed game terms. The shared chat rules
ignore 413 likely names and shared words in `generated/rules/shared.txt`, derived separately
from annotated names, places and ordinary English and French word counts.

`generated/tatoeba/en-extra.txt` and `generated/tatoeba/fr-extra.txt` add 10,857 entries from the same English
and French CC0 archives. We consider the top 8,000 words per language,
add French spellings without accents, then exclude short words and words
already covered by the core, MASSIVE or hand-written lists.

The [Finglish dataset](https://github.com/mmahdibarghi/finglish-dataset/tree/45682a2d114559ea92cf9f544eb17a0e7b2a17fe)
(MIT) supplies repeated Latin spellings. We also generate variants such as
`oo`, `ou` and `u` from these and the hand-written hints. The resulting
2,354 supplemental forms in `generated/rules/finglish.txt` are hints for the
shared transliteration rule. They are kept out of the three language
classes. The extraction excludes known English, French and unsupported words.
Distribute [the notices](CREDITS.txt) with the weights and chat adapters.

### Finglish in chat

Add informal Latin spellings to [romanized-fa.txt](curated/rules/romanized-fa.txt).
Most need a second, distinct hint. For example, `dmt grm` abbreviates
`damet garm` (roughly “nice one”). Repeating `dmt` gives no extra evidence.
Keep these abbreviations out of universal shorthand, which anyone can send.

Only add a spelling to [finglish-standalone.txt](curated/rules/finglish-standalone.txt)
if it already exists in the combined dictionary and identifies Persian on
its own, like `chetori` (“how are you?”). Check for names, shared greetings
and words in other languages first. A standalone match can block a player
learning another language. All models use this same list.

### Explicit slang

Profanity contributes language evidence. Keep English, French and Persian-script
words in their respective chat lists and Latin spellings of Persian in the
Finglish dictionary. Short forms like `kir` and `kos` also occur in other
languages. They need a more specific cue, even when repeated. Use the
[explicit slang set](../apps/ns_language_classifier_eval/explicit.json) to
check decisions for each learner language. Content moderation is separate.

## Unsupported languages

`generated/rules/contrast.txt` contains 30,392 words from the Arabic, German, Italian, Dutch,
Portuguese, Spanish and Turkish detailed Tatoeba exports, under
[CC BY 2.0 FR](https://creativecommons.org/licenses/by/2.0/fr/).
The links and contributor credits are in [CREDITS.txt](CREDITS.txt).
Each export contributes up to 5,000 frequent words. We separate 1,644
overlaps with existing lists into `generated/rules/overlap.txt`. For instance, “will” can
be German or English. Its presence alongside German words is weak evidence
for a switch to English. These lists help the classifier withhold a hint.
They do not add new output languages.

## Word pairs and competing spellings

The linear weight file carries a copy of `generated/context.bin`. The
[extraction script](../scripts/context_vocabulary.py) builds it from the pinned
Tatoeba sources above (up to 160,000 rows per language) and MASSIVE 1.1 training
partitions. It removes annotated slots in MASSIVE. Recurring words and adjacent
pairs are compared with the strongest competing language by relative frequency.
A key has to occur at least three times, reach 30 per million and be at least
four times as frequent as its closest competitor. There are 36,076 such cues.

A separate flag protects a strong English or French vote in an otherwise
monolingual message. It marks curated chat terms and words of at least three
letters seen at least three times in one language's Tatoeba sample and never
in the other. These flags cover 17,453 words. The combined table has 48,380
entries, with one row per distinct word or pair. The three digits after each
key encode the language index, cue weight and switch flags. Zero weight
means the word can only protect an existing vote.

The same file stores 16,453 trigrams. Each row has three big-endian Unicode
code points followed by eleven one-byte log frequencies. The first three
columns follow the supported language order. Arabic, German, Italian, Dutch,
Portuguese, Spanish, Turkish and Urdu supply comparison scores. Counts are
capped at 100 per word per source before summing. A trigram survives if any
column reaches 20 occurrences per million. The two detectors load these tables
with the weights. No Python or training corpus is needed at runtime.

## Regenerate the data

Run from the repository root with Python 3.13. Skip the downloads if the
original archives are already in `target/chat-sources/`. The scripts verify each input
against a fixed SHA-256 digest. The message extractor uses normalized
evaluation text only to exclude duplicates. Run `./scripts/fit-confidence.sh`
once to populate the private splits if they are missing. The dialogue scripts
below fetch the remaining evaluation samples.

```sh
mkdir -p target/chat-sources
for lang in eng fra; do
    curl -fLsS "https://downloads.tatoeba.org/exports/per_language/${lang}/${lang}_sentences_CC0.tsv.bz2" -o "target/chat-sources/$lang.bz2"
done
curl -fLsS https://downloads.tatoeba.org/exports/per_language/pes/pes_sentences_detailed.tsv.bz2 -o target/chat-sources/pes.bz2
for lang in ara deu ita nld por spa tur; do
    curl -fLsS "https://downloads.tatoeba.org/exports/per_language/${lang}/${lang}_sentences_detailed.tsv.bz2" -o "target/chat-sources/$lang.detail.bz2"
done
curl -fLsS https://amazon-massive-nlu-dataset.s3.amazonaws.com/amazon-massive-dataset-1.1.tar.gz -o target/chat-sources/massive.tar.gz
curl -fLsS https://raw.githubusercontent.com/mmahdibarghi/finglish-dataset/45682a2d114559ea92cf9f544eb17a0e7b2a17fe/PersianToFinglishDataset.txt -o target/chat-sources/finglish.txt
python3.13 -B scripts/vocabulary.py target/chat-sources
python3.13 -B scripts/conversation_vocabulary.py target/chat-sources
python3.13 -B scripts/contrast_vocabulary.py target/chat-sources
python3.13 -B scripts/context_vocabulary.py target/chat-sources
python3.13 -B scripts/dialogue_data.py
python3.13 -B scripts/dialogue_data.py --audit
python3.13 -B scripts/message_data.py target/chat-sources
pnpm train
./scripts/fit-confidence.sh
./scripts/benchmark-confidence.sh
pnpm build:playground
```
