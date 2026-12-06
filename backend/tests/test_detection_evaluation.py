import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from app.services.detection_evaluation import (
    evaluate_csv, evaluate_email_rows, evaluate_rows, evaluate_sms_rows,
)


class DetectionEvaluationTests(unittest.TestCase):
    def test_url_binary_metrics_and_four_verdict_counts(self):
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
            "true_positive": 1, "false_positive": 1,
            "true_negative": 1, "false_negative": 1,
        })
        self.assertEqual(report["verdict_counts"]["safe"], 2)
        self.assertEqual(report["verdict_counts"]["very_malicious"], 1)
        self.assertEqual(report["verdict_counts"]["suspicious"], 1)
        self.assertEqual(report["metrics"]["precision"], 0.5)
        self.assertEqual(report["metrics"]["recall"], 0.5)
        self.assertEqual(report["metrics"]["f1"], 0.5)
        self.assertTrue(report["safe_verdict_invariant"])

    def test_sms_evaluation_forces_embedded_url_lookups_offline(self):
        with patch(
            "app.services.detection_evaluation.score_sms",
            return_value=(0.0, ["no smishing indicators"]),
        ) as scorer:
            report = evaluate_sms_rows([
                {"message": "Your appointment is confirmed", "sender": "", "label": "legitimate"},
            ])
        scorer.assert_called_once_with(
            "Your appointment is confirmed", None, check_live_signals=False
        )
        self.assertEqual(report["verdict_counts"]["safe"], 1)

    def test_email_evaluation_forces_embedded_url_lookups_offline(self):
        with patch(
            "app.services.detection_evaluation.score_email",
            return_value=(20.0, ["risk signal"]),
        ) as scorer:
            report = evaluate_email_rows([
                {"subject": "Verify account", "body": "Please verify now", "sender": "sender@example.com", "label": "phishing"},
            ])
        scorer.assert_called_once_with(
            "Verify account", "Please verify now", "sender@example.com",
            check_live_signals=False,
        )
        self.assertEqual(report["verdict_counts"]["suspicious"], 1)

    def test_invalid_label_or_missing_required_field_is_rejected(self):
        with self.assertRaisesRegex(ValueError, "Invalid dataset row"):
            evaluate_rows([{"url": "https://example.test", "label": "unknown"}])
        with self.assertRaisesRegex(ValueError, "Invalid dataset row"):
            evaluate_sms_rows([{"message": " ", "label": "legitimate"}])

    def test_empty_dataset_returns_zero_metrics(self):
        report = evaluate_rows([])
        self.assertEqual(report["total"], 0)
        self.assertEqual(report["metrics"]["accuracy"], 0.0)
        self.assertTrue(report["safe_verdict_invariant"])

    def test_csv_requires_modality_columns(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "bad.csv"
            path.write_text("address,class\nhttps://example.test,legitimate\n", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "label column"):
                evaluate_csv(path)
            path.write_text("url,label\\nhttps://example.test,legitimate\\n", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "sms dataset must contain columns"):
                evaluate_csv(path, scan_type="sms")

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
