"""Small offline checks for the training and dialogue data pipelines."""

import unittest

from context_vocabulary import count, vocabulary, words
from dialogue_data import matches_script
from vocabulary import DATA


class ContextTests(unittest.TestCase):
    def test_curated_lists_have_one_sorted_unique_word_per_line(self):
        for path in (DATA / "curated").rglob("*.txt"):
            if path.parent.name == "messages":
                continue
            with self.subTest(path=path):
                lines = path.read_text(encoding="utf-8").splitlines()
                self.assertEqual(lines, sorted(set(lines)))
                for word in lines:
                    self.assertEqual(word.lower().split(), [word])

    def test_spelling_and_sentence_boundaries(self):
        self.assertEqual(words("E\u0301té می\u200cكنم!"), ["été", "میکنم"])
        singles, pairs = count(["hello again"] * 3 + ["my friend"] * 2)
        self.assertEqual(singles["hello"], 3)
        self.assertEqual(pairs, {"hello again": 3, "my friend": 2})

    def test_only_discriminative_phrases_survive(self):
        cues = vocabulary([("eng", [{"menu": 200, "morning": 40}, {"my menu": 20}]),
                           ("fra", [{"menu": 250, "matin": 25}, {"mon menu": 30}]),
                           ("deu", [{"menu": 100, "abend": 25}, {}])])
        result = {word: lang for word, lang, _ in cues}
        self.assertEqual(result, {"morning": 0, "my menu": 0, "matin": 1, "mon menu": 1})

    def test_subtitle_language_tags_require_matching_script(self):
        self.assertTrue(matches_script("fr", "Déjà là ?"))
        self.assertTrue(matches_script("fa", "سلام دوست من"))
        self.assertFalse(matches_script("ur", "English title"))
        self.assertFalse(matches_script("en", "سلام دوست من"))


if __name__ == "__main__":
    unittest.main()
