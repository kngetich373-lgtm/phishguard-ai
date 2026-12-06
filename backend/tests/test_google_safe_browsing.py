import json
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from app.services import web_risk as provider
from app.services.url_detection import generate_report_with_reputation


class FakeResponse:
    status = 200

    def __init__(self, payload):
        self.payload = json.dumps(payload).encode()

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        return False

    def read(self):
        return self.payload


class GoogleWebRiskTests(unittest.TestCase):
    def setUp(self):
        provider._CACHE.clear()
        self.settings = SimpleNamespace(
            threat_intel_enabled=True,
            google_web_risk_api_key="test-key",
            threat_intel_timeout_seconds=1.5,
        )

    def test_disabled_by_default_does_not_make_network_request(self):
        self.settings.threat_intel_enabled = False
        with patch.object(provider, "get_settings", return_value=self.settings), patch.object(
            provider, "urlopen"
        ) as request:
            result = provider.check_url_reputation("https://example.com")
        self.assertEqual(result.status, "disabled")
        request.assert_not_called()

    def test_missing_key_is_unavailable_not_clean(self):
        self.settings.google_safe_browsing_api_key = ""
        with patch.object(provider, "get_settings", return_value=self.settings):
            result = provider.check_url_reputation("https://example.com")
        self.assertEqual(result.status, "unavailable")
        self.assertEqual(result.error_code, "not_configured")
        self.assertIsNone(result.to_risk_factor())

    def test_threat_match_becomes_very_malicious_risk_factor(self):
        with patch.object(provider, "get_settings", return_value=self.settings), patch.object(
            provider, "urlopen",
            return_value=FakeResponse({"threat": {"threatTypes": ["SOCIAL_ENGINEERING"], "expireTime": "2099-01-01T00:00:00Z"}}),
        ) as request:
            result = provider.check_url_reputation("https://example.com/login")
        self.assertEqual(result.status, "match")
        self.assertEqual(result.threat_types, ("SOCIAL_ENGINEERING",))
        factor = result.to_risk_factor()
        self.assertEqual(factor["points"], 90)
        self.assertIn("SOCIAL_ENGINEERING", factor["reason"])
        request.assert_called()
        from urllib.parse import parse_qs, urlsplit
        submitted = parse_qs(urlsplit(request.call_args.args[0].full_url).query)
        self.assertEqual(submitted["uri"], ["https://example.com/login"])
        self.assertEqual(submitted["threatTypes"], ["MALWARE", "SOCIAL_ENGINEERING", "UNWANTED_SOFTWARE"])

    def test_no_match_is_neutral_and_not_cached(self):
        with patch.object(provider, "get_settings", return_value=self.settings), patch.object(
            provider, "urlopen", return_value=FakeResponse({})
        ) as request:
            first = provider.check_url_reputation("https://example.com")
            second = provider.check_url_reputation("https://example.com")
        self.assertEqual(first.status, "clean")
        self.assertEqual(second.status, "clean")
        self.assertFalse(second.cache_hit)
        self.assertIsNone(first.to_risk_factor())
        self.assertEqual(request.call_count, 2)

    def test_confirmed_match_cache_is_bounded_by_provider_expiry(self):
        response = FakeResponse({"threat": {
            "threatTypes": ["MALWARE"],
            "expireTime": "2099-01-01T00:00:00Z",
        }})
        with patch.object(provider, "get_settings", return_value=self.settings), patch.object(
            provider, "urlopen", return_value=response
        ) as request:
            first = provider.check_url_reputation("https://example.com/malware")
            second = provider.check_url_reputation("https://example.com/malware")
        self.assertEqual(first.status, "match")
        self.assertEqual(second.status, "match")
        self.assertTrue(second.cache_hit)
        request.assert_called_once()

    def test_expired_provider_match_is_not_used(self):
        response = FakeResponse({"threat": {
            "threatTypes": ["MALWARE"],
            "expireTime": "2000-01-01T00:00:00Z",
        }})
        with patch.object(provider, "get_settings", return_value=self.settings), patch.object(
            provider, "urlopen", return_value=response
        ):
            result = provider.check_url_reputation("https://example.com/expired")
        self.assertEqual(result.status, "unavailable")
        self.assertEqual(result.error_code, "expired_match")

    def test_confirmed_match_cache_is_bounded_by_provider_expiry(self):
        response = FakeResponse({"threat": {
            "threatTypes": ["MALWARE"],
            "expireTime": "2099-01-01T00:00:00Z",
        }})
        with patch.object(provider, "get_settings", return_value=self.settings), patch.object(
            provider, "urlopen", return_value=response
        ) as request:
            first = provider.check_url_reputation("https://example.com/malware")
            second = provider.check_url_reputation("https://example.com/malware")
        self.assertEqual(first.status, "match")
        self.assertEqual(second.status, "match")
        self.assertTrue(second.cache_hit)
        request.assert_called_once()

    def test_expired_provider_match_is_not_used(self):
        response = FakeResponse({"threat": {
            "threatTypes": ["MALWARE"],
            "expireTime": "2000-01-01T00:00:00Z",
        }})
        with patch.object(provider, "get_settings", return_value=self.settings), patch.object(
            provider, "urlopen", return_value=response
        ):
            result = provider.check_url_reputation("https://example.com/expired")
        self.assertEqual(result.status, "unavailable")
        self.assertEqual(result.error_code, "expired_match")

    def test_provider_timeout_is_unavailable_not_clean(self):
        with patch.object(provider, "get_settings", return_value=self.settings), patch.object(
            provider, "urlopen", side_effect=TimeoutError()
        ):
            result = provider.check_url_reputation("https://example.com")
        self.assertEqual(result.status, "unavailable")
        self.assertEqual(result.error_code, "network_error")
        self.assertIsNone(result.to_risk_factor())

    def test_confirmed_provider_match_can_override_trusted_domain_baseline(self):
        report = generate_report_with_reputation(
            "https://paypal.com",
            {"points": 90, "reason": "Google Web Risk confirmed a threat"},
            check_live_signals=False,
        )
        self.assertEqual(report["risk_percentage"], 90)
        self.assertEqual(report["verdict"], "very_malicious")


if __name__ == "__main__":
    unittest.main()
