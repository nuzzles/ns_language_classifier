# Baseline data

`eng.txt` and `fra.txt` contain the 3,000 most frequent matching word forms
from each of the [English](https://downloads.tatoeba.org/exports/per_language/eng/eng_sentences_CC0.tsv.bz2)
and [French](https://downloads.tatoeba.org/exports/per_language/fra/fra_sentences_CC0.tsv.bz2)
Tatoeba **CC0** exports dated 26 December 2026. Only the CC0 subsets were used.
See [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

`pes.txt` contains the 3,000 most frequent normalized Persian word forms from
32,091 sentences in the [detailed Persian export](https://downloads.tatoeba.org/exports/per_language/pes/pes_sentences_detailed.tsv.bz2)
of 26 December 2026. This source is licensed under
[CC BY 2.0 FR](https://creativecommons.org/licenses/by/2.0/fr/).
Keep [the contributor credits](CREDITS.txt) with the vocabulary and weights.
The weights package copies this notice into the same directory as the model.
The project's code licenses apply separately.

The extracted lists are checked in so fitting is repeatable offline. To reproduce
the extraction with Python 3.13, save those archives as `eng.bz2`, `fra.bz2` and `pes.bz2`
in a separate directory and run the following from the repository root.

```sh
python3 scripts/vocabulary.py /path/to/archives
```

The upstream links rotate. The script checks the original SHA-256 hashes and
refuses different snapshots. For a deliberate refresh, verify the licenses,
update the hashes and date, regenerate all three lists and re-evaluate.

`chat_*.txt` are small synthetic vocabulary supplements created for this project.
`romanized_fa.txt` and `unsupported.txt` are
hand-written hints for the decision rules. They are deliberately incomplete.
No private conversations were used.
