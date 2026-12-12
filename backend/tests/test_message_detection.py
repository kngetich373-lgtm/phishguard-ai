import unittest
from unittest.mock import patch

from app.services.message_indicators import extract_urls
from app.services.sms_detection import score_sms
from app.services.email_detection import score_email, _sender_identity


class MessageIndicatorTests(unittest.TestCase):
    def test_extracts_http_www_bare_and_defanged_links(self):
        found = extract_urls(
            "Visit https://bad.example/path, www.other.example/login and "
            "hxxps://spoof[.]example/verify. Contact me at person@example.com."
        )
        self.assertEqual(
            found,
            [
                "https://bad.example/path",
                "https://www.other.example/login",
                "https://spoof.example/verify",
            ],
        )

    def test_does_not_treat_email_addresses_as_urls(self):
        self.assertEqual(extract_urls("Send the report to analyst@example.com."), [])

    def test_deduplicates_and_respects_limit(self):
        self.assertEqual(
            extract_urls("https://one.example https://one.example two.example", limit=1),
            ["https://one.example"],
        )

    def test_sms_checks_bare_domain_link_with_url_engine(self):
        with (
            patch("app.services.sms_detection.score_url", return_value=(72.0, ["test signal"])) as url_score,
            patch("app.services.sms_detection.predict_text", return_value=None),
        ):
            score, reasons = score_sms(
                "Your parcel is delayed. Track it at delivery-check.example/track",
                check_live_signals=False,
            )
        self.assertGreaterEqual(score, 20)
        self.assertIn("Contains a link that itself shows phishing indicators", reasons)
        url_score.assert_called_once_with(
            "https://delivery-check.example/track", check_domain_age=False
        )

    def test_email_does_not_flag_brand_mentioned_in_body_as_sender_spoof(self):
        with (
            patch("app.services.email_detection.score_url", return_value=(0.0, [])),
            patch("app.services.email_detection.predict_text", return_value=None),
        ):
            score, reasons = score_email(
                "Meeting notes",
                "The team discussed PayPal integration and Google Workspace.",
                sender="Finance Team <finance@notifications.example>",
                check_live_signals=False,
            )
        self.assertEqual(score, 0.0)
        self.assertEqual(reasons, ["No known phishing indicators detected"])

    def test_email_flags_brand_display_name_on_unrelated_domain(self):
        with (
            patch("app.services.email_detection.score_url", return_value=(0.0, [])),
            patch("app.services.email_detection.predict_text", return_value=None),
        ):
            score, reasons = score_email(
                "Account notice",
                "Please review your account.",
                sender="PayPal Support <security@attacker.example.com>",
                check_live_signals=False,
            )
        self.assertEqual(score, 25.0)
        self.assertTrue(any("display name impersonates" in reason for reason in reasons))

    def test_email_detects_brand_domain_hidden_inside_attacker_domain(self):
        display_name, domain = _sender_identity(
            "PayPal Support <security@paypal.com.attacker.example.com>"
        )
        self.assertEqual(display_name, "PayPal Support")
        self.assertEqual(domain, "example.com")
        with (
            patch("app.services.email_detection.score_url", return_value=(0.0, [])),
            patch("app.services.email_detection.predict_text", return_value=None),
        ):
            score, reasons = score_email(
                "Account notice",
                "Please review your account.",
                sender="PayPal Support <security@paypal.com.attacker.example.com>",
                check_live_signals=False,
            )
        self.assertEqual(score, 25.0)
        self.assertTrue(any("example.com" in reason for reason in reasons))

    def test_email_detects_sender_domain_typosquatting_without_display_name(self):
        with (
            patch("app.services.email_detection.score_url", return_value=(0.0, [])),
            patch("app.services.email_detection.predict_text", return_value=None),
        ):
            score, reasons = score_email(
                "Account notice",
                "Please review your account.",
                sender="security@paypa1.com",
                check_live_signals=False,
            )
        self.assertEqual(score, 20.0)
        self.assertTrue(any("closely resembles the \"paypal\" brand domain" in reason for reason in reasons))

    def test_legitimate_brand_sender_domain_is_not_flagged(self):
        with (
            patch("app.services.email_detection.score_url", return_value=(0.0, [])),
            patch("app.services.email_detection.predict_text", return_value=None),
        ):
            score, reasons = score_email(
                "Receipt",
                "Thank you for your purchase.",
                sender="PayPal <service@paypal.com>",
                check_live_signals=False,
            )
        self.assertEqual(score, 0.0)
        self.assertEqual(reasons, ["No known phishing indicators detected"])

    def test_email_checks_bare_links(self):
        with (
            patch("app.services.email_detection.score_url", return_value=(80.0, ["test signal"])) as url_score,
            patch("app.services.email_detection.predict_text", return_value=None),
        ):
            score, reasons = score_email(
                "Delivery",
                "Review tracking at tracking-update.example/status.",
                check_live_signals=False,
            )
        self.assertEqual(score, 20.0)
        self.assertIn("Contains a link that itself shows phishing indicators", reasons)
        url_score.assert_called_once_with(
            "https://tracking-update.example/status", check_domain_age=False
        )


if __name__ == "__main__":
    unittest.main()
