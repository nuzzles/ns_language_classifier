"""Fit small, per-detector reliability tables without access to benchmark results."""

from pathlib import Path
import json

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "target/evaluation"
LANGUAGES = ("english", "french", "persian")
MODELS = ("classifier", "linear", "lingua", "fasttext", "restricted")


def histogram(rows):
    # Rust groups predictions by winning language and strength of word evidence.
    bins = [[[0, 0] for _ in range(6)] for _ in LANGUAGES]
    for row in rows:
        if row["bin"] is None:
            continue
        i = LANGUAGES.index(row["predicted"]["value"])
        cell = bins[i][row["bin"]]
        cell[1] += row["count"]
        if row["predicted"] == row["expected"]:
            cell[0] += row["count"]
    return bins


def scores(bins, rows):
    for row in rows:
        if row["bin"] is None:
            continue
        language = row["predicted"]["value"]
        hits, total = bins[LANGUAGES.index(language)][row["bin"]]
        # Add one success and one failure. Keep exact parity with Rust integer math.
        confidence = (hits + 1) * 10000 // (total + 2)
        expected = row["expected"]
        truth = expected["value"] if expected["kind"] == "language" else None
        yield confidence, language, truth, row["count"]


def cutoff(validation, block):
    """Maximize coverage subject to observed validation precision, across learners."""
    # Try only cutoffs supported by the calibration bins. A low-support bin
    # cannot earn a high score from just one or two correct predictions.
    for threshold in sorted({row[0] for row in validation}):
        if threshold < (9800 if block else 9500):
            continue
        # A strong English majority must not mask bad French or Persian decisions.
        for target in LANGUAGES:
            hits = total = 0
            for score, prediction, truth, count in validation:
                if score >= threshold and (prediction != target) == block:
                    total += count
                    if truth and (truth != target) == block:
                        hits += count
            if total < 100 or hits * 1000 < total * (999 if block else 990):
                break
        else:
            return threshold
    # No acceptable setting. Defer this action instead of lowering the goal.
    return None


def fit(calibration, validation):
    profiles = {}
    for name in MODELS:
        bins = histogram(calibration[name])
        rows = list(scores(bins, validation[name]))
        allow = cutoff(rows, False)
        block = cutoff(rows, True)
        profiles[name] = dict(bins=bins, allow=allow, block=block)
        print(name, "allow", allow, "block", block)
    return profiles


if __name__ == "__main__":
    profiles = fit(*(json.loads((DATA / (split + "-counts.json")).read_text())
                     for split in ("calibration", "validation")))
    output = ROOT / "crates/ns_language_classifier_chat/calibration.json"
    output.write_text("{\n" + ",\n".join(
        f'  "{name}": {json.dumps(profile)}' for name, profile in profiles.items()
    ) + "\n}\n")
