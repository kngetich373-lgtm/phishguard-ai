import unittest
from unittest.mock import patch

from app.services.url_detection import (
    generate_report,
    generate_report_with_reputation,
    is_trusted_official_domain,
    score_url,
)


class TrustedOfficialDomainRegressionTests(unittest.TestCase):
    def test_official_paypal_google_and_chatgpt_domains_are_exactly_safe(self):
        trusted_urls = (
            "https://paypal.com",
            "paypal.com",
            "https://www.paypal.com/",
            "https://paypal.com./",
            "https://google.com",
            "google.com",
            "https://accounts.google.com/signin",
            "https://chatgpt.com",
            "chatgpt.com",
        )
        for url in trusted_urls:
            with self.subTest(url=url):
                score, _ = score_url(url, check_domain_age=False)
                report = generate_report(url, check_live_signals=False)
                self.assertTrue(is_trusted_official_domain(url))
                self.assertEqual(score, 0.0)
                self.assertEqual(report["risk_percentage"], 0.0)
                self.assertEqual(report["verdict"], "safe")

    def test_official_domains_skip_generic_lookups_but_still_check_redirects(self):
        # Exact allowlist matches skip WHOIS, DNS, and CT age heuristics, but
        # must still inspect the final destination to catch open redirects.
        with patch(
            "app.services.url_detection.get_domain_age_days",
            side_effect=AssertionError("trusted domain performed WHOIS"),
        ), patch(
            "app.services.url_detection.resolves_in_dns",
            side_effect=AssertionError("trusted domain performed DNS"),
        ), patch(
            "app.services.url_detection.get_subdomain_first_seen_days",
            side_effect=AssertionError("trusted domain performed CT lookup"),
        ), patch(
            "app.services.url_detection.final_redirect_domain",
            return_value="paypal.com",
        ) as redirect_check:
            score, _ = score_url("https://paypal.com", check_domain_age=True)
        self.assertEqual(score, 0.0)
        redirect_check.assert_called_once_with("https://paypal.com")

    def test_brand_lookalikes_and_suffix_attacks_are_not_trusted(self):
        untrusted_urls = (
            "https://paypal.com.attacker.com",
            "https://paypa1.com",
            "https://secure-paypal-login.com",
            "https://google.com.attacker.com",
            "https://chatgpt-login.example",
        )
        for url in untrusted_urls:
            with self.subTest(url=url):
                self.assertFalse(is_trusted_official_domain(url))
                score, _ = score_url(url, check_domain_age=False)
                self.assertGreater(score, 0.0)

    def test_invalid_authority_and_nonstandard_port_are_not_trusted(self):
        for url in (
            "https://paypal.com:8443/",
            "https://paypal.com@attacker.example/",
            "javascript://paypal.com",
        ):
            with self.subTest(url=url):
                self.assertFalse(is_trusted_official_domain(url))

    def test_ml_reputation_enrichment_does_not_change_trusted_domain_score(self):
        report = generate_report_with_reputation(
            "https://chatgpt.com",
            {"points": 95, "reason": "unverified external reputation flag"},
            check_live_signals=False,
        )
        self.assertEqual(report["risk_percentage"], 0.0)
        self.assertEqual(report["verdict"], "safe")


if __name__ == "__main__":
    unittest.main()
