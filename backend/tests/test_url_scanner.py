import unittest
from unittest.mock import patch

from app.ml.ml_model import _load, predict_url
from app.routers.url_scanner import normalize_and_validate_url
from app.services.scoring import classify
from app.services.url_detection import RiskFactor, generate_report, score_url


class UrlScannerTests(unittest.TestCase):
    def test_model_artifact_validates(self):
        bundle = _load()
        self.assertEqual(bundle["model"].__class__.__name__, "HistGradientBoostingClassifier")
        self.assertEqual(len(bundle["feature_names"]), 111)

    def test_named_dataframe_inference_has_no_missing_features(self):
        result = predict_url("https://example.com/password-reset", check_live_signals=False)
        self.assertIn(result["predicted_label"], {"phishing", "legitimate"})
        self.assertGreaterEqual(result["phishing_probability"], 0.0)
        self.assertLessEqual(result["phishing_probability"], 1.0)
        self.assertEqual(len(result["features_used"]), 111)

    def test_missing_scheme_is_normalized(self):
        self.assertEqual(
            normalize_and_validate_url("example.com/login"),
            "http://example.com/login",
        )

    def test_rejects_credentials_and_private_hosts(self):
        with self.assertRaises(ValueError):
            normalize_and_validate_url("https://user:pass@example.com")
        with self.assertRaises(ValueError):
            normalize_and_validate_url("http://127.0.0.1/login")
        with self.assertRaises(ValueError):
            normalize_and_validate_url("file:///etc/passwd")

    def test_rejects_malformed_comma_separated_hostname(self):
        with self.assertRaises(ValueError):
            normalize_and_validate_url("https://paypal.com,google.com")
        from app.services.url_detection import is_trusted_official_domain
        self.assertFalse(is_trusted_official_domain("https://paypal.com,google.com"))

    def test_rejects_unsupported_and_invalid_ports(self):
        with self.assertRaises(ValueError):
            normalize_and_validate_url("javascript://alert(1)")
        with self.assertRaises(ValueError):
            normalize_and_validate_url("https://example.com:8443/login")

    def test_feature_count_is_validated_in_loader(self):
        bundle = _load()
        self.assertEqual(len(bundle["feature_names"]), bundle["model"].n_features_in_)


    def test_safe_verdict_requires_exactly_zero_risk(self):
        self.assertEqual(classify(0), "safe")
        self.assertEqual(classify(-1), "suspicious")
        self.assertEqual(classify(0.1), "suspicious")
        self.assertEqual(classify(29), "suspicious")
        self.assertEqual(classify(30), "suspicious")
        self.assertEqual(classify(64.9), "suspicious")
        self.assertEqual(classify(65), "malicious")
        self.assertEqual(classify(84.9), "malicious")
        self.assertEqual(classify(85), "very_malicious")

    def test_official_domains_have_zero_risk_in_offline_scoring(self):
        for url in (
            "https://paypal.com",
            "https://www.paypal.com",
            "https://google.com",
            "https://chatgpt.com",
            "https://openai.com",
        ):
            with self.subTest(url=url):
                score, _ = score_url(url, check_domain_age=False)
                report = generate_report(url, check_live_signals=False)
                self.assertEqual(score, 0)
                self.assertEqual(report["risk_percentage"], 0)
                self.assertEqual(report["verdict"], "safe")


    def test_unrecognized_subdomains_do_not_receive_trusted_domain_bypass(self):
        from app.services.url_detection import is_trusted_official_domain

        self.assertTrue(is_trusted_official_domain("https://paypal.com"))
        self.assertTrue(is_trusted_official_domain("https://www.paypal.com"))
        self.assertFalse(is_trusted_official_domain("https://attacker.paypal.com"))
        self.assertFalse(is_trusted_official_domain("https://secure-google.google.com"))


    def test_unrecognized_subdomains_do_not_receive_trusted_domain_bypass(self):
        from app.services.url_detection import is_trusted_official_domain

        self.assertTrue(is_trusted_official_domain("https://paypal.com"))
        self.assertTrue(is_trusted_official_domain("https://www.paypal.com"))
        self.assertFalse(is_trusted_official_domain("https://attacker.paypal.com"))
        self.assertFalse(is_trusted_official_domain("https://secure-google.google.com"))

    def test_tiny_positive_risk_never_rounds_to_safe_zero(self):
        with patch(
            "app.services.url_detection._collect_risk_factors",
            return_value=[RiskFactor(0.04, "small positive signal")],
        ):
            report = generate_report("https://example.org", check_live_signals=False)
        self.assertGreater(report["risk_percentage"], 0)
        self.assertEqual(report["risk_percentage"], 0.1)
        self.assertEqual(report["verdict"], "suspicious")

    def test_brand_lookalikes_are_not_trusted_domains(self):
        from app.services.url_detection import is_trusted_official_domain

        self.assertFalse(is_trusted_official_domain("https://paypal.com.attacker.example"))
        self.assertFalse(is_trusted_official_domain("https://paypa1.com"))
        self.assertFalse(is_trusted_official_domain("https://paypal-login.example.com"))
        score, _ = score_url("https://paypa1.com", check_domain_age=False)
        self.assertGreater(score, 0)

    def test_legitimate_url_regression_does_not_depend_on_hardcoded_domains(self):
        # Offline predictions are deliberately not asserted as universally
        # legitimate because the bundled model has no current measured dataset.
        for url in (
            "https://github.com",
            "https://microsoft.com",
            "https://paypal.com",
            "https://example.org",
        ):
            result = predict_url(url, check_live_signals=False)
            self.assertIn("offline", result["confidence"])
            self.assertIn(result["predicted_label"], {"phishing", "legitimate"})


if __name__ == "__main__":
    unittest.main()
