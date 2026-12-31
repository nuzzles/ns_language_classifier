"""Extract the baseline vocabulary from local Tatoeba CC0 archives (Python 3.13)."""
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
DATA = Path(__file__).resolve().parents[1] / "crates/ns_language_model/data"


def extract(directory):
    for lang, digest in ARCHIVES.items():
        source = directory / f"{lang}.bz2"
        if sha256(source.read_bytes()).hexdigest() != digest:
            raise ValueError(f"{source} differs from the December 2026 snapshot")
        counts = Counter()
        with bz2.open(source, "rt", encoding="utf-8") as sentences:
            for line in sentences:
                sentence = unicodedata.normalize("NFC", line.split("\t")[2].lower())
                counts.update(re.findall(r"[a-zàâçéèêëîïôûùüÿœ]{2,}", sentence))
        words = sorted(counts, key=lambda w: (-counts[w], w))[:3000]
        (DATA / f"{lang}.txt").write_text("\n".join(words) + "\n", encoding="utf-8")


if __name__ == "__main__":
    extract(Path(sys.argv[1]))
