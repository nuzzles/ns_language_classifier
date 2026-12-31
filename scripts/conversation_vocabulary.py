"""Extract supplemental word lists. See training-data/README.md for downloads."""

import bz2
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import re
import sys
import tarfile
import unicodedata

from vocabulary import (
    ARCHIVES, CHAT, CODES, GENERATED_RULES, MASSIVE_WORDS, RULES, TATOEBA,
    persian_words, read_words, save_words,
)

MASSIVE = "4cba5faa11c71437928e17cb1b9b3d8b8e727e7ea363a3a9a8045e19c0491577"
FINGLISH = "90c7801c911e7224c7c3600130e48336f0e41c83752e1c44fc67bc7b34fe510e"


def checked(path: Path, digest: str) -> Path:
    if sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError(f"Unexpected snapshot of {path}")
    return path


def utterances(archive: tarfile.TarFile, locale: str, names: Counter) -> Counter:
    """Count ordinary words, excluding slots like names, song titles and cities."""
    counts = Counter()
    with archive.extractfile(f"1.1/data/{locale}.jsonl") as rows:
        for row in rows:
            item = json.loads(row)
            if item["partition"] != "train":
                continue
            # Single-word person, artist and place names are poor language
            # clues. Count them separately from ordinary training words.
            if locale in ("en-US", "fr-FR"):
                names.update(re.findall(
                    r"\[(?:person|artist_name|place_name) : ([a-zà-öø-ÿ]{3,})\]",
                    item["annot_utt"].lower(),
                ))
            text = re.sub(r"\[[^]]*\]", " ", item["annot_utt"])
            text = unicodedata.normalize("NFC", text.lower())
            if locale == "fa-IR":
                counts.update(persian_words(text))
            else:
                counts.update(re.findall(r"[a-zàâçéèêëîïôûùüÿœ]{2,}", text))
    return counts


def extract(directory: Path) -> None:
    # Read the pinned archive directly. Only keep words that occur more than once.
    locales = {"en": "en-US", "fr": "fr-FR", "fa": "fa-IR"}
    names = Counter()
    with tarfile.open(checked(directory / "massive.tar.gz", MASSIVE)) as archive:
        counts = {lang: utterances(archive, locale, names) for lang, locale in locales.items()}

    # Ignore names only when they are much more common as names than as
    # ordinary words. Borrowings like "volume" occur often in both languages.
    en, fr = counts["en"], counts["fr"]
    neutral = {w for w, n in names.items() if n >= 2 and n > 3 * (en[w] + fr[w])}
    neutral.update(
        w for w in en.keys() & fr.keys()
        if len(w) >= 4 and min(en[w], fr[w]) >= 3 and max(en[w], fr[w]) <= 5 * min(en[w], fr[w])
    )
    # A place slot may be a generic noun like "airport" or "library".
    # Keep the core dictionary vote for these words.
    core = {lang: read_words(TATOEBA / f"{lang}.txt") for lang in locales}
    common_names = (core["en"] | core["fr"]) & names.keys()
    save_words(GENERATED_RULES / "shared.txt", sorted(neutral - common_names))

    # Keep curated chat terms out of every supplemental list. Adding a
    # borrowed greeting to another language can erase its existing vote.
    curated = set().union(*(read_words(CHAT / f"{lang}.txt") for lang in locales))
    known = curated.copy()
    for lang in locales:
        extra = {
            word for word, n in counts[lang].items()
            if n >= 2 and max(other[word] for other in counts.values()) <= 10 * n
        } - core[lang] - curated
        save_words(MASSIVE_WORDS / f"{lang}.txt", sorted(extra))
        known.update(core[lang], extra)

    # Keep the less frequent Tatoeba words separate from the original lists.
    # Add plain-keyboard French spellings only if they do not shadow a known
    # word. For instance, "déjà" can also be typed as "deja".
    romanized = read_words(RULES / "romanized-fa.txt")
    known.update(read_words(RULES / "unsupported.txt"), romanized)
    protected = known.copy()
    for lang in ("eng", "fra"):
        counts = Counter()
        with bz2.open(checked(directory / f"{lang}.bz2", ARCHIVES[lang]), "rt", encoding="utf-8") as rows:
            for row in rows:
                text = unicodedata.normalize("NFC", row.split("\t")[2].lower())
                counts.update(re.findall(r"[a-zàâçéèêëîïôûùüÿœ]{2,}", text))
        words = set(sorted(counts, key=lambda w: (-counts[w], w))[:8000])
        if lang == "fra":
            words.update(
                unicodedata.normalize("NFD", w).encode("ascii", "ignore").decode()
                for w in words.copy() if "œ" not in w
            )
        extra = {w for w in words if len(w) >= 3} - protected
        save_words(TATOEBA / f"{CODES[lang]}-extra.txt", sorted(extra))
        known.update(extra)

    # The first column is Persian in Latin letters. Avoid treating common
    # English and French words as transliteration evidence.
    lines = checked(directory / "finglish.txt", FINGLISH).read_text(encoding="utf-8").splitlines()
    counts = Counter()
    for line in lines[1:]:
        counts.update(re.findall(r"[a-z]{3,}", line.split("\t")[0].lower()))
    hints = {w for w, n in counts.items() if n >= 2} - known
    # Vowels in informal Latin spellings vary. Generate common alternatives
    # for repeated spellings, then discard collisions with supported words.
    for word in hints | romanized:
        if len(word) >= 4:
            hints.add(word.replace("aa", "a").replace("ee", "i"))
            for vowel in ("oo", "ou", "u"):
                hints.add(re.sub("oo|ou|u", vowel, word))
            if word.endswith("eh"):
                hints.add(word[:-1])
    save_words(GENERATED_RULES / "finglish.txt", sorted(hints - known))


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python3 scripts/conversation_vocabulary.py /path/to/archives")
    extract(Path(sys.argv[1]))
