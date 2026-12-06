import unittest

from app.models import Verdict
from app.services.scoring import classify
from app.services.url_detection import classify_score


class VerdictClassificationTests(unittest.TestCase):
    def test_all_four_verdict_thresholds(self):
        cases = (
            (0, "safe"),
            (0.0001, "suspicious"),
            (29.9, "suspicious"),
            (30, "suspicious"),
            (64.9, "suspicious"),
            (65, "malicious"),
            (84.9, "malicious"),
            (85, "very_malicious"),
            (100, "very_malicious"),
        )
        for score, expected in cases:
            with self.subTest(score=score):
                self.assertEqual(classify(score), expected)
                self.assertEqual(classify_score(score), expected)

    def test_database_verdict_enum_accepts_all_four_categories(self):
        self.assertEqual(
            {item.value for item in Verdict},
            {"safe", "suspicious", "malicious", "very_malicious"},
        )


if __name__ == "__main__":
    unittest.main()
