import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from app.services.detection_evaluation import evaluate_csv, evaluate_rows


class DetectionEvaluationTests(unittest.TestCase):
    def test_binary_metrics_and_four_verdict_counts(self):
        rows = [
            {"url": "https://safe.example", "label": "legitimate"},
            {"url": "https://phishing.example/login", "label": "phishing"},
            {"url": "https://false-positive.example", "label": "legitimate"},
            {"url": "https://missed.example", "label": "phishing"},
        ]
        with patch(
            "app.services.detection_evaluation.score_url",
            side_effect=[
                (0.0, ["no indicators"]),
                (90.0, ["confirmed signal"]),
                (12.0, ["weak signal"]),
                (0.0, ["no indicators"]),
            ],
        ):
            report = evaluate_rows(rows)

        self.assertEqual(report["total"], 4)
        self.assertEqual(report["confusion"], {
            "true_positive": 1,
            "false_positive": 1,
            "true_negative": 1,
            "false_negative": 1,
        })
        self.assertEqual(report["verdict_counts"]["safe"], 2)
        self.assertEqual(report["verdict_counts"]["very_malicious"], 1)
        self.assertEqual(report["verdict_counts"]["suspicious"], 1)
        self.assertEqual(report["metrics"]["precision"], 0.5)
        self.assertEqual(report["metrics"]["recall"], 0.5)
        self.assertEqual(report["metrics"]["f1"], 0.5)
        self.assertTrue(report["safe_verdict_invariant"])

    def test_invalid_label_is_rejected(self):
        with self.assertRaisesRegex(ValueError, "Invalid dataset row"):
            evaluate_rows([{"url": "https://example.test", "label": "unknown"}])

    def test_empty_dataset_returns_zero_metrics(self):
        report = evaluate_rows([])
        self.assertEqual(report["total"], 0)
        self.assertEqual(report["metrics"]["accuracy"], 0.0)
        self.assertTrue(report["safe_verdict_invariant"])

    def test_csv_requires_url_and_label_columns(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "bad.csv"
            path.write_text("address,class\nhttps://example.test,legitimate\n", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "url and label"):
                evaluate_csv(path)

    def test_csv_evaluation_is_offline(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "sample.csv"
            path.write_text(
                "url,label\nhttps://paypal.com,legitimate\n",
                encoding="utf-8",
            )
            with patch(
                "app.services.detection_evaluation.score_url",
                return_value=(0.0, ["official domain"]),
            ) as scorer:
                report = evaluate_csv(path)
        scorer.assert_called_once_with("https://paypal.com", check_domain_age=False)
        self.assertEqual(report["verdict_counts"]["safe"], 1)


if __name__ == "__main__":
    unittest.main()
