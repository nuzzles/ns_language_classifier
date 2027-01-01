"""Build private evaluation splits from pinned public archives. No model is run here."""

from collections import Counter, defaultdict
import gzip
from hashlib import sha256
import json
from pathlib import Path
import tarfile
import unicodedata

from conversation_vocabulary import checked, MASSIVE

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "target/chat-sources"
OUT = ROOT / "target/evaluation"
APP = ROOT / "apps/ns_language_classifier_eval"
OASST = "820146830e78634170f5a33d79d0b3e5022a7f169ce054886ad1f16e1d53a764"
CHAT_SETS = ("cases.json", "holdout.json", "challenge.json", "slang.json", "explicit.json")
LABELS = {"en": "english", "fr": "french", "fa": "persian"}


def key(text):
    return " ".join(unicodedata.normalize("NFKC", text).casefold().split())


def digest(value):
    return sha256(value.encode()).digest()


def conversations():
    """One message per tree. An author always belongs to the same split."""
    trees = {}
    with gzip.open(checked(DATA / "oasst2.gz", OASST)) as archive:
        for line in archive:
            row = json.loads(line)
            if not row["review_result"] or row["synthetic"] or row["deleted"]:
                continue
            text = (row["text"] or "").strip()
            author, tree = row["user_id"], row["message_tree_id"]
            if not author or not tree or not 1 <= len(text) <= 280 or not any(map(str.isalpha, text)):
                continue
            # Require explicit clean reviews, including a check for a mismatched language.
            labels = row.get("labels") or {}
            if any((labels.get(k) or {}).get("value") != 0
                   for k in ("spam", "lang_mismatch", "pii", "not_appropriate")):
                continue
            # Prefer the player's side of the conversation, then break ties by ID.
            order = (row["role"] != "prompter", digest(row["message_id"]))
            if tree not in trees or order < trees[tree][0]:
                trees[tree] = (order, author, row["lang"], text)

    pools = defaultdict(list)
    for tree in sorted(trees, key=digest):
        _, author, lang, text = trees[tree]
        bucket = digest(author)[0]
        split = "calibration" if bucket < 64 else "validation" if bucket < 128 else "conversations"
        pools[split, LABELS.get(lang, "unsupported")].append((text, author))
    return pools


def commands(seen):
    """Group translations by utterance ID and exclude all training utterances."""
    rows = []
    with tarfile.open(checked(DATA / "massive.tar.gz", MASSIVE)) as archive:
        for locale in ("en-US", "fr-FR", "fa-IR", "de-DE", "es-ES", "ar-SA", "it-IT"):
            with archive.extractfile(f"1.1/data/{locale}.jsonl") as source:
                for row in map(json.loads, source):
                    text = row["utt"].strip()
                    if row["partition"] == "train":
                        seen.add(key(text))
                    elif 1 <= len(text) <= 280:
                        rows.append((row["partition"], str(row["id"]), locale, text))
    for partition, group, locale, text in sorted(rows, key=lambda r: digest(r[1] + r[2])):
        if partition == "test":
            split = "commands"
        elif partition == "dev":
            split = "validation" if digest(group)[0] < 128 else "calibration"
        else:
            raise ValueError(partition)
        yield split, LABELS.get(locale[:2], "unsupported"), text


def build():
    OUT.mkdir(parents=True, exist_ok=True)
    seen = set()
    for filename in CHAT_SETS:
        for messages in json.loads((APP / filename).read_text()).values():
            for text in messages:
                if key(text) in seen:
                    raise ValueError("Repeated chat example: " + text)
                seen.add(key(text))

    splits = defaultdict(lambda: defaultdict(list))
    for split, label, text in commands(seen):
        limit = (0 if label == "unsupported" else 1000) if split == "commands" else 500
        if len(splits[split][label]) < limit and key(text) not in seen:
            splits[split][label].append(text)
            seen.add(key(text))
    assert sum(map(len, splits["commands"].values())) == 3000

    pools = conversations()
    authors = {}
    for split in ("calibration", "validation", "conversations"):
        print(split, "available", {label: len(pool) for (s, label), pool in pools.items() if s == split})
        final = split == "conversations"
        counts = Counter()
        quotas = {"french": 1000, "persian": 100, "unsupported": 1200} if final else {
            "french": 500, "persian": 50, "unsupported": 800, "english": 3600}
        # Fill the remaining places with English after reserving the smaller groups.
        for label in ("french", "persian", "unsupported", "english"):
            limit = quotas.get(label, 10000 - counts.total())
            for text, author in pools[split, label]:
                if counts[label] >= limit:
                    break
                if key(text) in seen:
                    continue
                assert authors.setdefault(author, split) == split
                splits[split][label].append(text)
                counts[label] += 1
                seen.add(key(text))
        if final and counts.total() != 10000:
            raise ValueError("Insufficient independent conversations")
        print(split, "OpenAssistant", counts)

    for split, groups in splits.items():
        groups = {label: texts for label, texts in groups.items() if texts}
        print(split, {key: len(values) for key, values in groups.items()})
        (OUT / (split + ".json")).write_text(json.dumps(groups, ensure_ascii=False))


if __name__ == "__main__":
    build()
