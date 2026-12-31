# Baseline data

`eng.txt` and `fra.txt` contain the 3,000 most frequent matching word forms
from each of the [English](https://downloads.tatoeba.org/exports/per_language/eng/eng_sentences_CC0.tsv.bz2)
and [French](https://downloads.tatoeba.org/exports/per_language/fra/fra_sentences_CC0.tsv.bz2)
Tatoeba **CC0** exports dated 26 December 2026. Only the CC0 subsets were used.
See [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

The extracted lists are checked in so fitting is repeatable offline. To reproduce
the extraction with Python 3.13, save those archives as `eng.bz2` and `fra.bz2`
in a separate directory and run the following from the repository root.

```sh
python3 scripts/vocabulary.py /path/to/archives
```

The upstream links rotate. The script checks the original SHA-256 hashes and
refuses different snapshots. For a deliberate refresh, verify the licenses,
update the hashes and date, regenerate both lists and re-evaluate.

`chat_*.txt` are small synthetic vocabulary supplements created for this project.
Persian uses only this supplement. `romanized_fa.txt` and `unsupported.txt` are
hand-written hints for the decision rules. They are deliberately incomplete.
No private conversations were used.
