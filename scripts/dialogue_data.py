"""Extract short dialogue for local checks. Publish aggregate counts only."""

import argparse

from collections import defaultdict
from hashlib import sha256
import json
import re
import unicodedata
from urllib.request import Request, urlopen
import zlib

from evaluation_data import APP, DATA, LABELS, OUT, checked, digest, key

# A bounded prefix avoids downloading the multi-gigabyte monolingual corpora.
SIZE = 2 * 1024 * 1024
PREFIXES = {
    "en": "a9d784bd35376e110b4c920c9a7143c6ec46566a07512deaf4ad82cd51d99827",
    "fr": "b796f1c18f5f552ffd07ef8606955a598d3bce6cdefa4439b3fa081126f50669",
    "fa": "061904bcbc89747c4ab858e9c53fe4df167491ef72f24c18510372bc67756542",
    "es": "263cef5ef3efc83f48c99114059bef1fd125e70f9a0922e6ebef9064338e8d3d",
    "de": "b4f6a319e5adbf627be643935b3eb7e6bc7c26353a43d5252f5fc99f35587ce6",
    "ar": "ce67159dee0394bd78b6e56063a84434e5427d636ec75e0ca16f037ca4a5418a",
    "ur": "c0b36948e5c8967c64a343278cc3f7f4cc9260139119621a24f7c902a85259e1",
    "pt": "25289cf4eec277e21ecd62b9771eaa3f49a76b014e7d2ad2c3ef07cd512db1c3",
}


def lines(lang, checksum):
    path = DATA / f"dialogue-{lang}.gz"
    if not path.exists():
        url = f"https://object.pouta.csc.fi/OPUS-OpenSubtitles/v2018/mono/{lang}.txt.gz"
        with urlopen(Request(url, headers={"Range": f"bytes=0-{SIZE-1}"}), timeout=90) as response:
            data = response.read(SIZE)
        if sha256(data).hexdigest() != checksum:
            raise ValueError(f"Different prefix for {lang}")
        path.write_bytes(data)
    # A range ends mid-stream. Ignore its final, possibly incomplete line.
    text = zlib.decompressobj(31).decompress(checked(path, checksum).read_bytes())
    return text.rsplit(b"\n", 1)[0].decode("utf8").splitlines()


def matches_script(lang, text):
    # Subtitle releases sometimes leave an English track in a different
    # language file. Check the source alphabet independently of both models.
    script = "ARABIC" if lang in {"fa", "ar", "ur"} else "LATIN"
    letters = [c for c in text if c.isalpha()]
    return len(letters) >= 4 and sum(unicodedata.name(c, "").startswith(script) for c in letters) * 2 > len(letters)


def build(audit=False):
    seen = set()
    inputs = [APP / "cases.json", APP / "holdout.json", APP / "challenge.json",
                 *(OUT / f"{split}.json" for split in ("calibration", "validation", "commands", "conversations"))]
    if audit:
        inputs.extend([OUT / "dialogue-dev.json", OUT / "dialogue.json"])
    for path in inputs:
        for messages in json.loads(path.read_text()).values():
            seen.update(map(key, messages))

    splits = {"dialogue-dev": defaultdict(list), "dialogue": defaultdict(list)}
    if audit:
        splits = {"dialogue-audit": defaultdict(list)}
    for lang, checksum in PREFIXES.items():
        data = lines(lang, checksum)
        # Use distant spans to reduce adjacent-line overlap. The flat files
        # have no film or speaker IDs, so correlated translations can remain.
        quarter = len(data) // 4
        pools = [data[quarter:len(data)//2]] if audit else [data[:quarter], data[-quarter:]]
        for split, pool in zip(splits, pools, strict=True):
            quota = 1500 if lang in LABELS else 100
            accepted = []
            for text in sorted(pool, key=digest):
                text = text.strip()
                if not 2 <= len(text.split()) <= 10 or len(text) > 280:
                    continue
                if not matches_script(lang, text) or re.search(r"https?://|www\.|@|<|>", text):
                    continue
                if key(text) in seen:
                    continue
                seen.add(key(text))
                accepted.append(text)
                if len(accepted) == quota:
                    break
            if len(accepted) != quota:
                raise ValueError(f"Insufficient {lang} samples")
            splits[split][LABELS.get(lang, "unsupported")].extend(accepted)
    for split, groups in splits.items():
        (OUT / f"{split}.json").write_text(json.dumps(groups, ensure_ascii=False))
        print(split, {lang: len(rows) for lang, rows in groups.items()})


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--audit", action="store_true", help="Sample the second quarter after the regular benchmark")
    build(parser.parse_args().audit)
