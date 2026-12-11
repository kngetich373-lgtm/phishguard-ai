import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from scripts import production_smoke


class ProductionSmokeTests(unittest.TestCase):
    def test_requires_https_by_default(self):
        with self.assertRaises(ValueError):
            production_smoke.validate_base_url("http://api.example.com", False)

    def test_allows_http_only_when_explicitly_enabled(self):
        self.assertEqual(
            production_smoke.validate_base_url("http://127.0.0.1:8000/", True),
            "http://127.0.0.1:8000",
        )

    def test_rejects_credentials_and_query_parameters(self):
        for url in (
            "https://user:password@api.example.com",
            "https://api.example.com?token=secret",
            "https://api.example.com#fragment",
        ):
            with self.subTest(url=url), self.assertRaises(ValueError):
                production_smoke.validate_base_url(url, False)

    @patch("scripts.production_smoke.request_json")
    def test_passes_health_readiness_and_scanner_schema(self, request_json):
        request_json.side_effect = [
            (200, {"status": "ok"}),
            (200, {"status": "ready"}),
            (200, {"paths": {
                "/api/scan/url": {},
                "/api/scan/sms": {},
                "/api/scan/email": {},
            }}),
        ]
        self.assertEqual(
            production_smoke.run_checks("https://api.example.com", 5),
            [
                "/api/health: HTTP 200, status=ok",
                "/api/ready: HTTP 200, status=ready",
                "/openapi.json: scanner routes present",
            ],
        )

    @patch("scripts.production_smoke.request_json")
    def test_fails_when_database_readiness_is_unavailable(self, request_json):
        request_json.side_effect = [
            (200, {"status": "ok"}),
            (503, {"status": "not_ready"}),
        ]
        with self.assertRaises(RuntimeError):
            production_smoke.run_checks("https://api.example.com", 5)

    @patch("scripts.production_smoke.request_json")
    def test_fails_when_a_scanner_route_is_missing(self, request_json):
        request_json.side_effect = [
            (200, {"status": "ok"}),
            (200, {"status": "ready"}),
            (200, {"paths": {"/api/scan/url": {}, "/api/scan/sms": {}}}),
        ]
        with self.assertRaisesRegex(RuntimeError, "email"):
            production_smoke.run_checks("https://api.example.com", 5)


if __name__ == "__main__":
    unittest.main()
