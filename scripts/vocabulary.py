"""Build the three word lists used by the Rust classifier.

See training-data/README.md for the Tatoeba snapshots and their licenses.
Rust later counts character n-grams in the resulting words.
"""

import bz2
from collections import Counter
from hashlib import sha256
from pathlib import Path
import re
import sys
import textwrap
import unicodedata

ARCHIVES = {
    "pes": "b00b0ece608da03b30cf1e0a9bf88d9d3c03256c4c9e068c0335cf0578c5dd90",
    "eng": "5f618742ccf2485934b2f56573d6b4f61bc7a6ccc6e87e0c12ddb6a47f554cfa",
    "fra": "6a186386a4c6c2356a57a27946a60ea659c99758ceb52debeb84991ce0672659",
}
# Use the same language codes as the Rust CLI for all local files.
CODES = {"eng": "en", "fra": "fr", "pes": "fa"}
DATA = Path(__file__).resolve().parents[1] / "training-data"
CHAT = DATA / "curated/chat"
RULES = DATA / "curated/rules"
GENERATED = DATA / "generated"
TATOEBA = GENERATED / "tatoeba"
MASSIVE_WORDS = GENERATED / "massive"
GENERATED_RULES = GENERATED / "rules"


def read_words(path: Path) -> set[str]:
    return set(path.read_text(encoding="utf-8").split())


def save_words(path: Path, words) -> None:
    """Preserve the caller's order, either frequency rank or alphabetical."""
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("".join(w + "\n" for w in words), encoding="utf-8")


def persian_words(sentence: str) -> list[str]:
    """Keep the same spelling for a word with or without a Persian half-space."""
    # Persian keyboards sometimes produce the Arabic forms of yeh and kaf.
    normalized = sentence.translate(str.maketrans("يك", "یک"))
    letters = "".join(c for c in normalized if c != "\u200c" and not unicodedata.combining(c))
    return re.findall(r"[ء-غف-يپچژکگۀی]{2,}", letters)


def write_credits(authors: set[str]) -> None:
    """Ship the attribution alongside the derived word list and model."""
    notice = """Persian vocabulary adapted from the Persian sentences of Tatoeba contributors.
https://downloads.tatoeba.org/exports/per_language/pes/pes_sentences_detailed.tsv.bz2
Snapshot of 26 December 2026, licensed under CC BY 2.0 FR.
https://creativecommons.org/licenses/by/2.0/fr/

We normalized spelling, selected the 3,000 most frequent word forms and
counted character fragments. No sentences are redistributed.

Contributors from the source export

"""
    names = textwrap.fill(", ".join(sorted(authors)), width=80, break_long_words=False)
    # Only the Tatoeba contributor list changes with this export.
    credits = DATA / "CREDITS.txt"
    marker = "\nConversational vocabulary\n"
    other_sources = credits.read_text(encoding="utf-8").split(marker, 1)[1]
    credits.write_text(notice + names + "\n" + marker + other_sources, encoding="utf-8")


def extract(directory: Path) -> None:
    """Write the 3,000 most frequent words per language, one word per line."""
    for lang, digest in ARCHIVES.items():
        # Tatoeba updates its downloads. Check the file so we can repeat the same run.
        source = directory / f"{lang}.bz2"
        if sha256(source.read_bytes()).hexdigest() != digest:
            raise ValueError(f"{source} differs from the December 2026 snapshot")

        counts = Counter()
        authors = set()
        with bz2.open(source, "rt", encoding="utf-8") as sentences:
            for line in sentences:
                # The third tab-separated field holds the sentence. Lowercase it
                # and normalize accents so equivalent spellings count together.
                fields = line.split("\t")
                sentence = unicodedata.normalize("NFC", fields[2].lower())
                if lang == "pes":
                    # Only the detailed export includes contributor names.
                    if fields[3] != r"\N":
                        authors.add(fields[3])
                    counts.update(persian_words(sentence))
                    continue

                # Count runs of at least two letters. For example, "j'aime"
                # contributes "aime" and skips the single letter before it.
                counts.update(re.findall(r"[a-zàâçéèêëîïôûùüÿœ]{2,}", sentence))

        if lang == "pes":
            write_credits(authors)

        # Rank by frequency, breaking ties alphabetically for a stable list.
        # Only the words go into the model, so each appears once in the file.
        words = sorted(counts, key=lambda word: (-counts[word], word))[:3000]
        save_words(TATOEBA / f"{CODES[lang]}.txt", words)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python3 scripts/vocabulary.py /path/to/archives")
    extract(Path(sys.argv[1]))
