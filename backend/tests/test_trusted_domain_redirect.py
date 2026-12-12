import unittest
from unittest.mock import patch

from app.services.url_detection import generate_report


class TrustedDomainRedirectTests(unittest.TestCase):
    def test_allowlisted_domain_redirecting_to_external_domain_is_flagged(self):
        with patch(
            "app.services.url_detection.final_redirect_domain",
            return_value="attacker.example.com",
        ):
            report = generate_report(
                "https://paypal.com/redirect?target=external",
                check_live_signals=True,
            )
        self.assertEqual(report["risk_percentage"], 35.0)
        self.assertEqual(report["verdict"], "suspicious")
        self.assertTrue(any("redirects to a different" in item["reason"] for item in report["factors"]))

    def test_allowlisted_domain_with_unavailable_redirect_check_is_not_claimed_verified(self):
        with patch(
            "app.services.url_detection.final_redirect_domain",
            return_value=None,
        ):
            report = generate_report(
                "https://paypal.com/account",
                check_live_signals=True,
            )
        self.assertEqual(report["risk_percentage"], 0.0)
        self.assertEqual(report["verdict"], "safe")
        self.assertTrue(any("final destination is unverified" in item["reason"] for item in report["factors"]))

    def test_offline_allowlisted_domain_does_not_perform_redirect_lookup(self):
        with patch("app.services.url_detection.final_redirect_domain") as redirect_check:
            report = generate_report(
                "https://paypal.com/account",
                check_live_signals=False,
            )
        redirect_check.assert_not_called()
        self.assertEqual(report["risk_percentage"], 0.0)
        self.assertEqual(report["verdict"], "safe")


if __name__ == "__main__":
    unittest.main()
