"""Check the message training set without downloading source archives."""

import json
import unittest

from context_vocabulary import words
from evaluation_data import APP, CHAT_SETS
from message_data import messages
from vocabulary import DATA


class MessageTests(unittest.TestCase):
    def test_only_training_text_outside_slots_is_used(self):
        rows = [json.dumps({"partition": part, "annot_utt": "Call [person : Sam] on my phone"})
                for part in ("train", "test", "dev")]
        self.assertEqual(list(messages(rows)), ["call on my phone"])

    def test_chat_evaluations_and_training_messages_are_disjoint(self):
        seen = {" ".join(words(text)) for name in CHAT_SETS
                for group in json.loads((APP / name).read_text()).values() for text in group}
        for path in DATA.glob("*/messages/*.txt"):
            with self.subTest(path=path):
                for text in path.read_text(encoding="utf-8").splitlines():
                    self.assertTrue(1 <= len(text) <= 280)
                    key = " ".join(words(text))
                    self.assertFalse(key in seen, key)
                    seen.add(key)
