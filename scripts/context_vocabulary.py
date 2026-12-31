"""Learn language cues from recurring words and adjacent word pairs."""

import bz2
from collections import Counter
import json
import math
import struct
from itertools import islice
from pathlib import Path
import re
import sys
import tarfile
import unicodedata

from contrast_vocabulary import ARCHIVES as OTHER
from conversation_vocabulary import checked, MASSIVE
from vocabulary import ARCHIVES, CHAT, CODES, DATA, GENERATED

LANGUAGES = tuple(CODES.values())


def words(text):
    """Match the Rust tokenizer's case, accents and Persian keyboard variants."""
    text = unicodedata.normalize("NFC", text.lower()).translate(str.maketrans("يك", "یک"))
    text = "".join(c for c in text if c != "\u200c" and not unicodedata.combining(c))
    return re.findall(r"[^\W\d_]+", text)


def count(lines):
    """Count a phrase only within a sentence. Never join across speakers."""
    singles, pairs = Counter(), Counter()
    for line in lines:
        tokens = words(line)
        singles.update(tokens)
        pairs.update(a + " " + b for a, b in zip(tokens, tokens[1:]))
    return [dict((w, n) for w, n in group.items() if n >= 2) for group in (singles, pairs)]


def sources(directory):
    # Bound the work for the large comparison languages. These use the
    # same pinned snapshots and attributions as the baseline dictionaries.
    for code, digest in (ARCHIVES | OTHER).items():
        suffix = ".bz2" if code in ARCHIVES else ".detail.bz2"
        with bz2.open(checked(directory / (code + suffix), digest), "rt", encoding="utf8") as rows:
            yield code, count(row.split("\t")[2] for row in islice(rows, 160000))
    # Names, cities and titles are often shared. Ignore the annotated slots.
    with tarfile.open(checked(directory / "massive.tar.gz", MASSIVE), "r|gz") as archive:
        for entry in archive:
            if entry.name.endswith(".jsonl"):
                with archive.extractfile(entry) as rows:
                    yield Path(entry.name).stem[:2], count(
                        re.sub(r"\[[^]]*\]", " ", row["annot_utt"])
                        for row in map(json.loads, rows) if row["partition"] == "train"
                    )


def vocabulary(corpora):
    # Rank a clue by how much more common it is in its best language than
    # in any competitor. Normalize by corpus size so English cannot dominate.
    best = {lang: {} for lang in (*LANGUAGES, "other")}
    for code, groups in corpora:
        lang = CODES.get(code, code)
        scores = best[lang if lang in LANGUAGES else "other"]
        for group in groups:
            total = sum(group.values())
            for word, n in group.items():
                if len(word) < 2 or n < 3:
                    continue
                strength = n * 1000000 // total
                scores[word] = max(scores.get(word, 0), strength)

    for word in sorted(set().union(*(best[lang] for lang in LANGUAGES))):
        values = [scores.get(word, 0) for scores in best.values()]
        first, second = sorted(values, reverse=True)[:2]
        if first < 30 or first < 4 * second or values[-1] == first:
            continue
        # Shared words get a weaker vote. A pair can resolve two words
        # that individually occur in several languages.
        strength = 2 if first >= 12 * second and first >= 100 else 1
        yield word, values.index(first), strength


# Keep the first three in Rust language order. The other columns only
# challenge a guess. They never cause a block in their own right.
RIVALS = ("eng en", "fra fr", "pes fa", "ara ar", "deu de", "ita it",
          "nld nl", "por pt", "spa es", "tur tr", "ur")


def trigrams(corpora):
    """Learn which spellings favor a language over its closest competitor."""
    probabilities = []
    for codes in RIVALS:
        counts = Counter()
        for code in codes.split():
            for word, frequency in corpora[code][0].items():
                padded = "^" + word + "$"
                for i in range(len(word)):
                    # Cap very common words so they don't drown out other endings.
                    counts[padded[i:i + 3]] += min(frequency, 100)
        total = counts.total()
        probabilities.append({g: n / total for g, n in counts.items()})

    for gram in sorted(set().union(*probabilities)):
        rates = [column.get(gram, 0) * 1_000_000 for column in probabilities]
        if max(rates) >= 20:
            # Half-bit log scores keep each column to one byte. Add one
            # occurrence per million to avoid a log of zero.
            yield gram, bytes(round(2 * math.log2(1 + rate)) for rate in rates)


def switch_words(directory):
    """Flag common English and French words that can signal a language switch."""
    counts = []
    for code in ("eng", "fra"):
        # Keep singletons here. Even one occurrence in both languages
        # means we should be cautious about treating the word as exclusive.
        path = checked(directory / (code + ".bz2"), ARCHIVES[code])
        with bz2.open(path, "rt", encoding="utf8") as rows:
            counts.append(Counter(word for line in rows for word in words(line.split("\t")[2])))

    flags = Counter()
    for i, lang in enumerate(("en", "fr")):
        exclusive = {w for w, n in counts[i].items() if n >= 3 and len(w) >= 3 and not counts[1-i][w]}
        chat = words((CHAT / f"{lang}.txt").read_text(encoding="utf8"))
        for word in exclusive.union(chat):
            flags[word] |= 1 << i
    return flags


def encode(corpora, switches):
    """Fixed-width trigram rows followed by the sorted UTF-8 word and pair list."""
    rows = bytearray()
    for gram, scores in trigrams(corpora):
        rows.extend(struct.pack(">III", *map(ord, gram)))
        rows.extend(scores)
    cues = {word: (lang, strength) for word, lang, strength in vocabulary(corpora.items())}
    # A switch flag can protect a minority vote without adding any new
    # votes. Such entries have strength zero unless they already had a cue.
    lines = []
    for word in sorted(cues.keys() | switches.keys()):
        lang, strength = cues.get(word, (0, 0))
        lines.append(f"{word}\t{lang}{strength}{switches[word]}\n")
    return b"NSCTX002" + struct.pack("<I", len(rows)) + rows + "".join(lines).encode()


if __name__ == "__main__":
    directory = Path(sys.argv[1]) if len(sys.argv) > 1 else DATA.parent / "target/chat-sources"
    GENERATED.mkdir(exist_ok=True)
    (GENERATED / "context.bin").write_bytes(encode(dict(sources(directory)), switch_words(directory)))
