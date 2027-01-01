"""Build a balanced set of short messages from MASSIVE training partitions."""

from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import re
import sys
import tarfile

from context_vocabulary import words
from conversation_vocabulary import MASSIVE, checked
from evaluation_data import APP, CHAT_SETS, OUT
from vocabulary import CHAT, GENERATED, save_words

SUPPORTED = ("en-US", "fr-FR", "fa-IR")
OTHER = ("ar-SA", "ur-PK", "de-DE", "es-ES", "it-IT", "pt-PT", "nl-NL", "tr-TR")


def messages(rows):
    """Remove names and other annotated slots before sampling distinct requests."""
    for row in map(json.loads, rows):
        if row["partition"] != "train":
            continue
        tokens = words(re.sub(r"\[[^]]*\]", " ", row["annot_utt"]))
        if 3 <= len(tokens) <= 12:
            yield " ".join(tokens)


def reserved():
    """Use only normalized text for deduplication. Keep benchmark labels private."""
    splits = ("calibration", "validation", "conversations", "commands", "dialogue-dev",
              "dialogue", "dialogue-audit")
    paths = [APP / name for name in CHAT_SETS] + [OUT / f"{name}.json" for name in splits]
    seen = set()
    for path in paths:
        for group in json.loads(path.read_text()).values():
            seen.update(" ".join(words(text)) for text in group)
    for path in (CHAT.parent / "messages").glob("*.txt"):
        for text in path.read_text().splitlines():
            key = " ".join(words(text))
            if key in seen:
                raise ValueError(f"Repeated curated message in {path}")
            seen.add(key)
    return seen


def extract(directory):
    excluded = reserved()
    # A fixed quota per locale keeps English and larger source pools in check.
    groups = {}
    with tarfile.open(checked(directory / "massive.tar.gz", MASSIVE), "r|gz") as archive:
        for entry in archive:
            locale = Path(entry.name).stem
            if locale not in SUPPORTED + OTHER:
                continue
            with archive.extractfile(entry) as rows:
                groups[locale] = set(messages(rows)) - excluded

    # Drop ambiguous duplicates across languages before taking the sample.
    occurrences = Counter(text for group in groups.values() for text in group)
    output = GENERATED / "messages"
    other = []
    for locale in SUPPORTED + OTHER:
        limit = 3500 if locale in SUPPORTED else 650
        unique = (s for s in groups[locale] if occurrences[s] == 1)
        sample = sorted(unique, key=lambda s: sha256(s.encode()).digest())[:limit]
        if len(sample) != limit:
            raise ValueError(f"Not enough messages for {locale}: {len(sample)}")
        if locale in OTHER:
            other.extend(sample)
        else:
            save_words(output / f"{locale[:2]}.txt", sorted(sample))
    save_words(output / "other.txt", sorted(other))


if __name__ == "__main__":
    extract(Path(sys.argv[1]))
