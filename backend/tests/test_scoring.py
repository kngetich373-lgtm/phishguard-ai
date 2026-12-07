import unittest
from unittest.mock import patch

from app.models import Verdict
from app.services.scoring import classify
from app.services.url_detection import classify_score, generate_report_with_reputation
from app.ml.ml_model import ml_to_risk_factor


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


    def test_reputation_factor_adds_points_and_recalculates_raw_contributions(self):
        base_report = {
            "risk_percentage": 20.0,
            "raw_total_points": 20.0,
            "score_cap": 100.0,
            "verdict": "suspicious",
            "factors": [
                {"points": 20.0, "weight_percent": 100.0, "reason": "A heuristic indicator fired."},
                {"points": 0, "weight_percent": 0.0, "reason": "A non-scoring observation."},
            ],
        }
        with patch("app.services.url_detection.generate_report", return_value=base_report):
            report = generate_report_with_reputation(
                "https://untrusted-example.test/login",
                {"points": 55.0, "reason": "Threat intelligence reports this URL."},
            )

        self.assertEqual(report["raw_total_points"], 75.0)
        self.assertEqual(report["risk_percentage"], 75.0)
        self.assertEqual(report["verdict"], "malicious")
        self.assertEqual(len(report["factors"]), 3)
        self.assertEqual(sum(1 for item in report["factors"] if item["points"] > 0), 2)
        self.assertEqual(report["factors"][-1]["points"], 0)
        self.assertAlmostEqual(sum(item["weight_percent"] for item in report["factors"]), 100.0, places=1)

    def test_reputation_factor_respects_score_cap_but_preserves_raw_total(self):
        base_report = {
            "risk_percentage": 80.0,
            "raw_total_points": 80.0,
            "score_cap": 100.0,
            "verdict": "malicious",
            "factors": [
                {"points": 80.0, "weight_percent": 100.0, "reason": "A heuristic indicator fired."},
            ],
        }
        with patch("app.services.url_detection.generate_report", return_value=base_report):
            report = generate_report_with_reputation(
                "https://untrusted-example.test/login",
                {"points": 55.0, "reason": "Threat intelligence reports this URL."},
            )

        self.assertEqual(report["raw_total_points"], 135.0)
        self.assertEqual(report["risk_percentage"], 100.0)
        self.assertEqual(report["score_cap"], 100.0)
        self.assertEqual(report["verdict"], "very_malicious")

    def test_ml_legitimate_probability_is_preserved_as_zero_point_evidence(self):
        factor = ml_to_risk_factor({
            "phishing_probability": 0.04,
            "predicted_label": "legitimate",
            "confidence": "medium (some live lookups failed/unavailable)",
            "model_name": "HistGradientBoostingClassifier",
        })
        self.assertEqual(factor["points"], 0.0)
        self.assertEqual(factor["source"], "ml_model")
        self.assertIn("4.0% phishing probability", factor["reason"])
        self.assertIn("96.0% legitimate probability", factor["reason"])

    def test_ml_phishing_probability_contribution_is_explicit_and_capped_by_confidence(self):
        factor = ml_to_risk_factor({
            "phishing_probability": 0.8,
            "predicted_label": "phishing",
            "confidence": "medium (some live lookups failed/unavailable)",
            "model_name": "HistGradientBoostingClassifier",
        })
        self.assertEqual(factor["points"], 24.0)
        self.assertEqual(factor["source"], "ml_model")


if __name__ == "__main__":
    unittest.main()
