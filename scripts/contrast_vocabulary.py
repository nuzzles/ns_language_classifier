"""Build a list of words that signal unsupported languages in chat."""

import bz2
from collections import Counter
from hashlib import sha256
from pathlib import Path
import re
import sys
import textwrap
import unicodedata

from vocabulary import (
    CHAT, CODES, DATA, GENERATED_RULES, MASSIVE_WORDS, RULES, TATOEBA,
    persian_words, save_words,
)

# Detailed Tatoeba exports include the contributor needed for attribution.
ARCHIVES = {
    "ara": "2c0211c0e56bfa29f25de470bc23583b295948fcc0410b3988ae9f6c9aa9cef2",
    "deu": "57e5e7353e4844aaf79472662fa58ac6854fa14a1d7d9f274ae54b7ecb4f5d1b",
    "ita": "b0f34e2f181924a7003825336be236ecfb0607f6420f23860c1b02318c21606d",
    "nld": "0bffcda9d33f857fd5443595489af372faed87da9a1951d4f8bcfeb7ea484856",
    "por": "acc16bc9978d7edad7fe4feef7e644aca4e0201d8d3765692c36083294b3f98d",
    "spa": "00d60002d7885a77d2d1ff042c8188384e7e6d7b65b80c07e62e917de0804fbf",
    "tur": "66d0a24c75af14bf47acc9c8870f29a43234dc684c69883a727918fff9dd744e",
}


def extract(directory: Path) -> None:
    words = set()
    authors = set()
    for lang, digest in ARCHIVES.items():
        path = directory / f"{lang}.detail.bz2"
        if sha256(path.read_bytes()).hexdigest() != digest:
            raise ValueError(f"Unexpected snapshot of {path}")

        # Count each language separately so larger exports don't dominate.
        counts = Counter()
        with bz2.open(path, "rt", encoding="utf-8") as rows:
            for row in rows:
                fields = row.split("\t")
                if fields[3] != r"\N":
                    authors.add(fields[3])
                text = unicodedata.normalize("NFC", fields[2].lower())
                if lang == "ara":
                    counts.update(persian_words(text))
                else:
                    counts.update(re.findall(r"[a-zà-öø-ÿğış]{3,}", text))
        common = sorted(counts, key=lambda word: (-counts[word], word))[:5000]
        words.update(word for word in common if counts[word] >= 5 and len(word) >= 3)

    # Leave shared words to the supported classifiers. Avoid counting a
    # transliteration as evidence for a different language.
    common_words = words.copy()
    lists = [RULES / "romanized-fa.txt", RULES / "unsupported.txt", GENERATED_RULES / "finglish.txt"]
    for folder in (CHAT, TATOEBA, MASSIVE_WORDS):
        lists.extend(folder / f"{code}.txt" for code in CODES.values())
    lists.extend([TATOEBA / "en-extra.txt", TATOEBA / "fr-extra.txt"])
    for path in lists:
        text = path.read_text(encoding="utf-8")
        words.difference_update(text.split())
        words.difference_update(persian_words(text))
    # Keep overlaps separately. "will" alone can be English, but in a
    # German sentence it cannot establish a switch to English.
    for name, vocabulary in [("contrast", words), ("overlap", common_words - words)]:
        save_words(GENERATED_RULES / f"{name}.txt", sorted(vocabulary))

    # Preserve notices for the other training sources on each refresh.
    credits = DATA / "CREDITS.txt"
    marker = "\nUnsupported language vocabulary\n"
    prefix = credits.read_text(encoding="utf-8").split(marker, 1)[0]
    names = textwrap.fill(", ".join(sorted(authors)), width=80, break_long_words=False)
    urls = "\n".join(f"https://downloads.tatoeba.org/exports/per_language/{lang}/{lang}_sentences_detailed.tsv.bz2"
                     for lang in ARCHIVES)
    credits.write_text(prefix + marker + f"""
Adapted from Tatoeba contributors under CC BY 2.0 FR.
https://creativecommons.org/licenses/by/2.0/fr/
We normalized and counted words, kept frequent forms and removed overlaps.
{urls}

Contributors from the source exports

{names}
""", encoding="utf-8")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python3 scripts/contrast_vocabulary.py /path/to/archives")
    extract(Path(sys.argv[1]))
