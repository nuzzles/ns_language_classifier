"""Build the English and French word lists used by the Rust classifier.

Run python3 scripts/vocabulary.py /path/to/archives with eng.bz2 and fra.bz2
from the Tatoeba CC0 exports. Rust later counts n-grams in the resulting words.
"""

import bz2
from collections import Counter
from hashlib import sha256
from pathlib import Path
import re
import sys
import unicodedata

ARCHIVES = {
    "eng": "5f618742ccf2485934b2f56573d6b4f61bc7a6ccc6e87e0c12ddb6a47f554cfa",
    "fra": "6a186386a4c6c2356a57a27946a60ea659c99758ceb52debeb84991ce0672659",
}
DATA = Path(__file__).resolve().parents[1] / "crates/ns_languages/data"


def extract(directory: Path) -> None:
    """Write the 3,000 most frequent words per language, one word per line."""
    for lang, digest in ARCHIVES.items():
        # Tatoeba updates its downloads. Check the file so we can repeat the same run.
        source = directory / f"{lang}.bz2"
        if sha256(source.read_bytes()).hexdigest() != digest:
            raise ValueError(f"{source} differs from the December 2026 snapshot")

        counts = Counter()
        with bz2.open(source, "rt", encoding="utf-8") as sentences:
            for line in sentences:
                # The third tab-separated field holds the sentence. Lowercase it
                # and normalize accents so equivalent spellings count together.
                sentence = unicodedata.normalize("NFC", line.split("\t")[2].lower())

                # Count runs of at least two letters. For example, "j'aime"
                # contributes "aime" and skips the single letter before it.
                counts.update(re.findall(r"[a-zàâçéèêëîïôûùüÿœ]{2,}", sentence))

        # Rank by frequency, breaking ties alphabetically for a stable list.
        # Only the words go into the model, so each appears once in the file.
        words = sorted(counts, key=lambda word: (-counts[word], word))[:3000]
        (DATA / f"{lang}.txt").write_text("\n".join(words) + "\n", encoding="utf-8")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python3 scripts/vocabulary.py /path/to/archives")
    extract(Path(sys.argv[1]))
