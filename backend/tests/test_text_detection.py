import unittest
from unittest.mock import patch

from app.ml.text_preprocessing import prepare_text
from app.services.sms_detection import score_sms
from app.services.email_detection import score_email


class TextPreprocessingTests(unittest.TestCase):
    def test_masks_links_addresses_and_phone_numbers(self):
        prepared = prepare_text(
            "Visit https://example.com and email person@example.com or call +1 555 123 4567"
        )
        self.assertIn("urltoken", prepared)
        self.assertIn("emailtoken", prepared)
        self.assertIn("phonetoken", prepared)
        self.assertNotIn("person@example.com", prepared)
        self.assertNotIn("https://example.com", prepared)


class TextModelIntegrationTests(unittest.TestCase):
    @patch(
        "app.services.sms_detection.predict_text",
        return_value={
            "probability": 0.94,
            "threshold": 0.42,
            "risk_score": 94.0,
            "model_name": "test-model",
            "model_version": "test",
        },
    )
    def test_sms_model_score_is_combined_with_rules(self, _predict):
        score, reasons = score_sms("Hello, please read this message")
        self.assertEqual(score, 94.0)
        self.assertTrue(any("SMS text ML model" in reason for reason in reasons))

    @patch(
        "app.services.email_detection.predict_text",
        return_value={
            "probability": 0.91,
            "threshold": 0.4,
            "risk_score": 91.0,
            "model_name": "test-model",
            "model_version": "test",
        },
    )
    def test_email_model_score_is_combined_with_rules(self, _predict):
        score, reasons = score_email("Account notice", "Please review this message")
        self.assertEqual(score, 91.0)
        self.assertTrue(any("Email text ML model" in reason for reason in reasons))

    @patch("app.services.sms_detection.predict_text", return_value=None)
    def test_sms_uses_rules_when_model_artifact_is_missing(self, _predict):
        score, reasons = score_sms("Hello, are we still meeting at six?")
        self.assertEqual(score, 0.0)
        self.assertIn("No known smishing indicators detected", reasons)


if __name__ == "__main__":
    unittest.main()
