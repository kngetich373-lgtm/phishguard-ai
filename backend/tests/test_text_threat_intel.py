import unittest
from types import SimpleNamespace
from unittest.mock import patch

from app.schemas import EmailScanRequest, SMSScanRequest, URLScanRequest
from app.services.text_threat_intel import check_embedded_links


class ExplicitThreatIntelConsentTests(unittest.TestCase):
    def test_all_scanner_requests_default_to_no_third_party_sharing(self):
        self.assertFalse(URLScanRequest(url="https://example.com").share_with_google_web_risk)
        self.assertFalse(SMSScanRequest(message="Hello there").share_with_google_web_risk)
        self.assertFalse(EmailScanRequest(body="Hello there").share_with_google_web_risk)

    def test_no_consent_never_calls_provider(self):
        with patch("app.services.text_threat_intel.check_url_reputation") as provider:
            result = check_embedded_links(["https://example.com"], consented=False)
        provider.assert_not_called()
        self.assertEqual(result["checked"], 0)
        self.assertEqual(result["risk_points"], 0)

    def test_consent_checks_only_extracted_urls_and_match_is_very_malicious(self):
        provider_result = SimpleNamespace(
            status="match",
            to_risk_factor=lambda: {"points": 90, "reason": "Google Web Risk confirmed malware"},
        )
        with patch(
            "app.services.text_threat_intel.check_url_reputation",
            return_value=provider_result,
        ) as provider:
            result = check_embedded_links(
                ["https://bad.example/path).", "https://second.example"],
                consented=True,
            )
        provider.assert_called_once_with("https://bad.example/path")
        self.assertEqual(result["risk_points"], 90)
        self.assertIn("Google Web Risk", result["reasons"][0])

    def test_provider_failure_is_degraded_not_a_clean_reputation_result(self):
        with patch(
            "app.services.text_threat_intel.check_url_reputation",
            return_value=SimpleNamespace(status="unavailable", to_risk_factor=lambda: None),
        ):
            result = check_embedded_links(["https://unknown.example"], consented=True)
        self.assertTrue(result["unavailable"])
        self.assertEqual(result["risk_points"], 0)
        self.assertTrue(result["reasons"])


if __name__ == "__main__":
    unittest.main()
