"""Run with python3 -B -m unittest discover -s scripts."""

import unittest

from calibrate import LANGUAGES, cutoff, histogram, scores


class CalibrationTests(unittest.TestCase):
    def test_counts_are_weighted_and_smoothed(self):
        def row(label, count, bucket=1):
            return {"bin": bucket, "count": count,
                    "predicted": {"kind": "language", "value": "english"},
                    "expected": {"kind": "language", "value": label}}

        bins = histogram([row("english", 97), row("french", 1), row("english", 60, None)])
        self.assertEqual(bins[0][1], [97, 98])
        self.assertEqual(list(scores(bins, [row("english", 5), row("french", 2, 4)])),
                         [(9800, "english", "english", 5), (5000, "english", "french", 2)])

    def test_majority_language_cannot_mask_a_bad_allow_rate(self):
        validation = [(9900, lang, lang, 100) for lang in LANGUAGES]
        validation.extend([(9700, "english", "english", 5000), (9700, "french", None, 2)])
        self.assertEqual(cutoff(validation, False), 9900)

    def test_blocks_need_more_evidence_and_unknowns_count_as_errors(self):
        validation = [(9900, lang, lang, 100) for lang in LANGUAGES]
        validation.append((9900, "english", None, 1))
        self.assertEqual(cutoff(validation, False), 9900)
        self.assertIsNone(cutoff(validation, True))

    def test_too_few_actions_disable_the_cutoff(self):
        validation = [(9999, lang, lang, 49) for lang in LANGUAGES]
        self.assertIsNone(cutoff(validation, True))
        self.assertIsNone(cutoff(validation, False))


if __name__ == "__main__":
    unittest.main()
